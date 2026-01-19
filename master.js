const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = 3000;
const DIRS = ['segments', 'finished', 'videos', 'video_out'];
DIRS.forEach(d => !fs.existsSync(d) && fs.mkdirSync(d));

let globalVideoQueue = [];
let currentVideo = null;
let taskQueue = [];
let totalSegments = 0;
let batchTotal = 0;        // 👈 新增：記錄當前批次的總影片數
let completedVideos = 0;   // 👈 新增：記錄此批次已完成的影片數
let slaveStats = {}; // 儲存每個 Slave 的即時效能數據

const upload = multer({ dest: 'finished/' });
let slaveDataHistory = {};
let videoMetadata = {};

function updateSlaveHistory(wsId, data) {
    if (!slaveDataHistory[wsId]) slaveDataHistory[wsId] = [];
    
    const now = Date.now();
    // 插入新數據，帶上時間戳
    slaveDataHistory[wsId].push({
        fps: parseFloat(data.fps || 0),
        speed: parseFloat(data.speed?.replace('x', '') || 0),
        timestamp: now
    });

    // 移除超過 10 秒的舊數據
    slaveDataHistory[wsId] = slaveDataHistory[wsId].filter(item => now - item.timestamp <= 10000);
}

function getSlaveAverage(wsId) {
    const history = slaveDataHistory[wsId] || [];
    if (history.length === 0) return { fps: 0, speed: '0x' };

    const sumFps = history.reduce((a, b) => a + b.fps, 0);
    const sumSpeed = history.reduce((a, b) => a + b.speed, 0);

    return {
        fps: (sumFps / history.length).toFixed(1),
        speed: (sumSpeed / history.length).toFixed(2) + 'x'
    };
}

function broadcastStatus() {
    const activeSlaves = Array.from(wss.clients).filter(ws => ws.isSlave);
    
    // 計算每個 Slave 的 10s 平均
    const slavesInfo = activeSlaves.map(ws => {
        const avg = getSlaveAverage(ws.id);
        const isBusy = taskQueue.some(t => t.assignedTo === ws.id && t.status === 'processing');
        return {
            id: ws.id,
            busy: isBusy,
            stats: isBusy ? avg : null // 傳送平均值而非原始值
        };
    });

    // 計算全域 10s 平均指標
    const globalMetrics = {
        totalFps: slavesInfo.reduce((sum, s) => sum + parseFloat(s.stats?.fps || 0), 0),
        avgSpeed: slavesInfo.filter(s => s.busy).length > 0
            ? (slavesInfo.reduce((sum, s) => sum + parseFloat(s.stats?.speed || 0), 0) / slavesInfo.filter(s => s.busy).length).toFixed(2) + 'x'
            : '0x',
        activeNodes: slavesInfo.filter(s => s.busy).length
    };

    const data = JSON.stringify({
        type: 'STATUS_UPDATE',
        stats: {
            videoList: fs.readdirSync('videos').filter(f => f.match(/\.(mp4|mkv|avi)$/)),
            globalQueue: globalVideoQueue,
            videoMetadata, // 👈 傳送各影片的片段總數
            allQueuedVideos: [currentVideo, ...globalVideoQueue].filter(Boolean), // 👈 傳送完整清單
            completedInCurrent: taskQueue.filter(t => t.status === 'completed').length,
            batchTotal,                                // 👈 傳送：批次總數
            completedVideos,                           // 👈 傳送：已完成數量
            currentVideo,
            total: totalSegments,
            completed: taskQueue.filter(t => t.status === 'completed').length,
            globalMetrics,
            slaves: slavesInfo
        }
    });
    wss.clients.forEach(c => c.readyState === 1 && c.send(data));
}

function clearTempDirs() {
    ['segments', 'finished'].forEach(dir => {
        const files = fs.readdirSync(dir);
        for (const file of files) fs.unlinkSync(path.join(dir, file));
    });
    taskQueue = [];
    totalSegments = 0;
    slaveStats = {}; 
}

async function processNextVideo() {
    if (globalVideoQueue.length === 0 || currentVideo) return;
    currentVideo = globalVideoQueue.shift();
    clearTempDirs();
    const inputPath = path.join('videos', currentVideo);
    const cmd = `ffmpeg -y -i "${inputPath}" -f segment -segment_time 10 -map 0 -c:v copy -c:a copy -reset_timestamps 1 -segment_format mp4 -movflags +frag_keyframe+empty_moov+default_base_moof "segments/part_%03d.mp4"`;
    try {
        await execPromise(cmd);
        const files = fs.readdirSync('segments').sort();
        totalSegments = files.length;
        videoMetadata[currentVideo] = totalSegments;
        taskQueue = files.map(f => ({ filename: f, status: 'pending', assignedTo: null }));
        wss.clients.forEach(c => c.send(JSON.stringify({ type: 'TASKS_READY' })));
        broadcastStatus();
    } catch (err) {
        currentVideo = null;
        processNextVideo();
    }
}

async function mergeSegments() {
    const finishedFiles = fs.readdirSync('finished').sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const listPath = path.join(__dirname, 'concat_list.txt');
    const content = finishedFiles.map(f => `file '${path.join(__dirname, 'finished', f).replace(/\\/g, '/')}'`).join('\n');
    fs.writeFileSync(listPath, content);
    const outputName = `video_out/${currentVideo}`;
    await execPromise(`ffmpeg -y -f concat -safe 0 -i "${listPath}" -c:v copy -c:a copy "${outputName}"`);
    completedVideos += 1;
    currentVideo = null;
    broadcastStatus();
    processNextVideo();
}

wss.on('connection', (ws) => {
    ws.id = Math.random().toString(36).substring(2, 10);
    ws.isSlave = false;
    broadcastStatus();

    ws.on('message', async (rawData) => {
        try {
            const msg = JSON.parse(rawData);
            if (msg.type === 'IS_SLAVE') {
                ws.isSlave = true;
            } else if (msg.type === 'GET_STATUS') {
                broadcastStatus();
            } else if (msg.type === 'SLAVE_PROGRESS') {
                updateSlaveHistory(ws.id, msg.data);
                // 這裡不需要立刻 broadcast，建議用 setInterval 固定頻率推播
            } else if (msg.type === 'ADD_TO_QUEUE') {
                const targets = Array.isArray(msg.filenames) ? msg.filenames : [msg.filenames];
                // 當隊列為空且開始新任務時，重置計數器
                if (globalVideoQueue.length === 0 && !currentVideo) {
                    batchTotal = targets.length;
                    completedVideos = 0;
                } else {
                    // 如果是追加入隊，則累加總數
                    batchTotal += targets.length;
                }
                
                globalVideoQueue.push(...targets);
                processNextVideo();
            } else if (msg.type === 'REQUEST_TASK') {
                const task = taskQueue.find(t => t.status === 'pending');
                if (task) {
                    task.status = 'processing';
                    task.assignedTo = ws.id;
                    ws.send(JSON.stringify({ 
                        type: 'NEW_TASK', 
                        filename: task.filename, 
                        ffmpegParams: '-c:v libx264 -preset fast -crf 23 -c:a copy' 
                        // ffmpegParams: '-c:v copy -an' 
                    }));
                } else {
                    ws.send(JSON.stringify({ type: 'NO_TASKS' }));
                }
            }
            broadcastStatus();
        } catch (e) { console.error(e); }
    });

    ws.on('close', () => {
        taskQueue.forEach(t => { if (t.assignedTo === ws.id) t.status = 'pending'; });
        delete slaveStats[ws.id];
        broadcastStatus();
    });
});

app.use('/download', express.static('segments'));
app.post('/upload/:filename', upload.single('file'), (req, res) => {
    const task = taskQueue.find(t => t.filename === req.params.filename);
    if (task) {
        fs.renameSync(req.file.path, path.join('finished', req.params.filename));
        task.status = 'completed';
    }
    if (taskQueue.length > 0 && taskQueue.every(t => t.status === 'completed')) mergeSegments();
    broadcastStatus();
    res.sendStatus(200);
});

server.listen(PORT, () => console.log(`Master Running on port ${PORT}`));
clearTempDirs()
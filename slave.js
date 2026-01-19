const WebSocket = require('ws');
const axios = require('axios');
const fs = require('fs');
const { spawn } = require('child_process'); // 👈 改用 spawn
const FormData = require('form-data');
const path = require('path');

const MASTER_URL = 'http://localhost:3000';
const MASTER_WS = 'ws://localhost:3000';

function parseProgress(data) {
    const obj = {};
    data.toString().split('\n').forEach(line => {
        const [k, v] = line.split('=');
        if (k) obj[k.trim()] = v ? v.trim() : '';
    });
    return obj;
}

function connect() {
    const ws = new WebSocket(MASTER_WS);
    ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'IS_SLAVE' }));
        ws.send(JSON.stringify({ type: 'REQUEST_TASK' }));
    });

    ws.on('message', async (data) => {
        const msg = JSON.parse(data);
        if (msg.type === 'NEW_TASK') {
            const { filename, ffmpegParams } = msg;
            const input = `in_${filename}`;
            const output = `out_${filename}`;

            const res = await axios({ url: `${MASTER_URL}/download/${filename}`, responseType: 'stream' });
            res.data.pipe(fs.createWriteStream(input)).on('finish', () => {
                // FFmpeg 指令加上 -progress pipe:1
                const args = ['-y', '-i', input, ...ffmpegParams.split(' '), '-progress', 'pipe:1', output];
                const ffmpeg = spawn('ffmpeg', args);

                ffmpeg.stdout.on('data', (d) => {
                    const prog = parseProgress(d);
                    if (prog.frame) {
                        ws.send(JSON.stringify({
                            type: 'SLAVE_PROGRESS',
                            data: { fps: prog.fps, speed: prog.speed, frame: prog.frame, time: prog.out_time }
                        }));
                    }
                });

                ffmpeg.on('close', async () => {
                    const form = new FormData();
                    form.append('file', fs.createReadStream(output));
                    await axios.post(`${MASTER_URL}/upload/${filename}`, form, { headers: form.getHeaders() });
                    fs.unlinkSync(input); fs.unlinkSync(output);
                    ws.send(JSON.stringify({ type: 'REQUEST_TASK' }));
                });
            });
        } else if (msg.type === 'TASKS_READY' || msg.type === 'NO_TASKS') {
            setTimeout(() => ws.send(JSON.stringify({ type: 'REQUEST_TASK' })), msg.type === 'NO_TASKS' ? 5000 : 0);
        }
    });
    ws.on('close', () => setTimeout(connect, 3000));
}
connect();
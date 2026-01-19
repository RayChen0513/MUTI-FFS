import React, { useEffect, useState, useRef } from 'react';
import styled, { keyframes, createGlobalStyle } from 'styled-components';
import { 
  Server, Cpu, Plus, ChevronUp, ChevronDown, 
  Trash2, Send, Film, Activity, ListChecks
} from 'lucide-react';

// 強制清理全域樣式
const GlobalStyle = createGlobalStyle`
  body, html, #root {
    margin: 0;
    padding: 0;
    width: 100%;
    min-height: 100vh;
    background: #0f172a;
  }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

const AppContainer = styled.div`
  min-height: 100vh;
  color: #f8fafc;
  padding: 1rem;
  box-sizing: border-box;
  @media (min-width: 768px) { padding: 2.5rem; }
`;

const Header = styled.header`
  margin-bottom: 2rem;
  text-align: left;
  h1 {
    font-size: 2rem;
    font-weight: 900;
    margin: 0;
    background: linear-gradient(90deg, #3b82f6, #60a5fa);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  p { color: #94a3b8; font-size: 0.875rem; }
`;

const Layout = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
  animation: ${fadeIn} 0.5s ease-out;
  @media (min-width: 1024px) { grid-template-columns: 1fr 1fr; }
`;

const Panel = styled.div`
  background: rgba(30, 41, 59, 0.7);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 20px;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  height: 500px;
  box-shadow: 0 10px 30px -10px rgba(0,0,0,0.5);
`;

const PanelHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  h2 { font-size: 1.1rem; display: flex; align-items: center; gap: 0.5rem; color: #60a5fa; margin: 0; }
`;

const ScrollList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding-right: 0.5rem;
  &::-webkit-scrollbar { width: 4px; }
  &::-webkit-scrollbar-thumb { background: #334155; border-radius: 10px; }
`;

const ItemCard = styled.div<{ $active?: boolean }>`
  background: ${props => props.$active ? 'rgba(59, 130, 246, 0.2)' : 'rgba(51, 65, 85, 0.4)'};
  border: 1px solid ${props => props.$active ? '#3b82f6' : 'transparent'};
  border-radius: 12px;
  padding: 0.85rem;
  margin-bottom: 0.75rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  transition: 0.2s;
  &:hover { background: rgba(59, 130, 246, 0.15); }
`;

const MetricsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
  margin: 2rem 0;
  @media (min-width: 768px) { grid-template-columns: repeat(3, 1fr); }
`;

const MetricCard = styled.div`
  background: rgba(30, 41, 59, 0.5);
  border: 1px solid rgba(59, 130, 246, 0.1);
  border-radius: 16px;
  padding: 1rem;
  text-align: center;
  label { display: block; color: #94a3b8; font-size: 0.7rem; text-transform: uppercase; margin-bottom: 0.25rem; }
  span { font-size: 1.25rem; font-weight: 800; color: #fff; }
`;

const SlaveTrack = styled.div`
  display: flex;
  gap: 1rem;
  overflow-x: auto;
  padding: 1rem 0;
  margin-bottom: 5rem;
  &::-webkit-scrollbar { display: none; }
`;

const SlaveCard = styled.div<{ $busy: boolean }>`
  background: rgba(30, 41, 59, 0.6);
  min-width: 200px;
  padding: 1rem;
  border-radius: 16px;
  border: 1px solid ${props => props.$busy ? '#3b82f655' : 'rgba(255,255,255,0.05)'};
`;

const FloatingSubmit = styled.button`
  position: fixed;
  bottom: 1.5rem;
  right: 1.5rem;
  left: 1.5rem;
  @media (min-width: 768px) { left: auto; width: auto; }
  background: #3b82f6;
  color: white;
  padding: 1rem 2rem;
  border-radius: 14px;
  font-weight: 800;
  border: none;
  box-shadow: 0 10px 25px rgba(59, 130, 246, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  cursor: pointer;
  &:disabled { background: #1e293b; color: #475569; box-shadow: none; cursor: not-allowed; }
`;

const ProgressContainer = styled.div`
  background: rgba(30, 41, 59, 0.5);
  border: 1px solid rgba(59, 130, 246, 0.1);
  border-radius: 20px;
  padding: 1.5rem;
  margin-bottom: 2rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
`;

const ProgressBarWrapper = styled.div`
  width: 100%;
  h4 { margin: 0 0 0.5rem 0; font-size: 0.75rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 1px; }
  .bar-bg { width: 100%; height: 8px; background: #1e293b; border-radius: 4px; overflow: hidden; }
  .bar-fill { height: 100%; background: #3b82f6; transition: width 0.4s ease; box-shadow: 0 0 10px #3b82f6aa; }
  .percentage { float: right; font-weight: 800; color: #fff; font-size: 0.8rem; }
`;

export default function ModernDashboard() {
  const [stats, setStats] = useState<any>({ videoList: [], globalQueue: [], slaves: [] });
  const [localQueue, setLocalQueue] = useState<string[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<number | null>(null);
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    const socket = new WebSocket(`ws://${window.location.host}/ws`);
    socket.onopen = () => socket.send(JSON.stringify({ type: 'GET_STATUS' }));
    socket.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'STATUS_UPDATE') setStats(msg.stats);
    };
    ws.current = socket;
    return () => socket.close();
  }, []);

  const addToQueue = (name: string) => {
    if (!localQueue.includes(name)) setLocalQueue([...localQueue, name]);
  };

  const reorder = (dir: 'up' | 'down') => {
    if (selectedRight === null) return;
    const nextIdx = dir === 'up' ? selectedRight - 1 : selectedRight + 1;
    if (nextIdx < 0 || nextIdx >= localQueue.length) return;
    const newArr = [...localQueue];
    [newArr[selectedRight], newArr[nextIdx]] = [newArr[nextIdx], newArr[selectedRight]];
    setLocalQueue(newArr);
    setSelectedRight(nextIdx);
  };

  const calculateProgress = () => {
    const { 
      batchTotal,       // 總影片數 (例如: 4)
      completedVideos,  // 已完整完成的影片數 (例如: 1)
      total,            // 當前影片的總片段數 (例如: 60)
      completed         // 當前影片已完成的片段數 (例如: 31)
    } = stats;

    // 如果沒有任務，全部回傳 0
    if (!batchTotal || batchTotal === 0) return { current: 0, overall: 0 };

    // 1. 當前影片百分比 (片段級別)
    const currentPercent = total > 0 ? (completed / total) * 100 : 0;

    // 2. 整體進度百分比 (作業數分數加權)
    // 公式：(已完成影片數 / 總數) + (1 / 總數 * 當前影片完成率)
    const finishedWeight = (completedVideos / batchTotal);
    const currentWeight = (1 / batchTotal) * (currentPercent / 100);
    
    const overallPercent = (finishedWeight + currentWeight) * 100;

    return { 
      current: Math.min(currentPercent, 100), 
      overall: Math.min(overallPercent, 100) 
    };
  };

  const progress = calculateProgress();

  return (
    <>
      <GlobalStyle />
      <AppContainer>
        <Header>
          <h1>MUTI-FFS CLUSTER</h1>
          <p>分散式轉檔任務編排系統 (10s AVG Smoothing)</p>
        </Header>

        <ProgressContainer>
          <ProgressBarWrapper>
            <h4>當前影片進度 <span className="percentage">{progress.current.toFixed(1)}%</span></h4>
            <div className="bar-bg">
              <div className="bar-fill" style={{ width: `${progress.current}%` }}></div>
            </div>
            <p style={{fontSize:'0.6rem', color:'#475569', marginTop:'4px'}}>{stats.currentVideo || '無作業'}</p>
          </ProgressBarWrapper>

          <ProgressBarWrapper>
            <h4>整體隊列總進度 <span className="percentage">{progress.overall.toFixed(1)}%</span></h4>
            <div className="bar-bg" style={{background: '#0f172a'}}>
              <div className="bar-fill" style={{ width: `${progress.overall}%`, background: 'linear-gradient(90deg, #3b82f6, #60a5fa)' }}></div>
            </div>
          </ProgressBarWrapper>
        </ProgressContainer>

        <MetricsGrid>
          <MetricCard><label>叢集總算力</label><span>{stats.globalMetrics?.totalFps.toFixed(0) || 0} FPS</span></MetricCard>
          <MetricCard><label>平均倍速</label><span>{stats.globalMetrics?.avgSpeed || '0x'}</span></MetricCard>
          <MetricCard><label>在線節點</label><span>{stats.globalMetrics?.activeNodes || 0} Nodes</span></MetricCard>
        </MetricsGrid>

        <Layout>
          <Panel>
            <PanelHeader>
              <h2><Film size={18} /> Media Library</h2>
              <span style={{fontSize:'0.7rem', color:'#64748b'}}>{stats.videoList.length} Files</span>
            </PanelHeader>
            <ScrollList>
              {stats.videoList.map((f: string) => (
                <ItemCard key={f} $active={selectedLeft === f} onClick={() => setSelectedLeft(f)}>
                  <span style={{fontSize:'0.85rem', overflow:'hidden', textOverflow:'ellipsis'}}>{f}</span>
                  <Plus size={18} onClick={(e) => { e.stopPropagation(); addToQueue(f); }} style={{color:'#3b82f6'}}/>
                </ItemCard>
              ))}
            </ScrollList>
          </Panel>

          <Panel>
            <PanelHeader>
              <h2><Activity size={18} /> Task Sequence</h2>
              <div style={{display:'flex', gap:'8px'}}>
                <ChevronUp size={20} onClick={() => reorder('up')} style={{opacity: selectedRight===null?0.2:1, cursor:'pointer'}}/>
                <ChevronDown size={20} onClick={() => reorder('down')} style={{opacity: selectedRight===null?0.2:1, cursor:'pointer'}}/>
                <Trash2 size={18} onClick={() => { setLocalQueue(localQueue.filter((_, i) => i !== selectedRight)); setSelectedRight(null); }} style={{color:'#ef4444', cursor:'pointer'}}/>
              </div>
            </PanelHeader>
            <ScrollList>
              {localQueue.map((name, idx) => (
                <ItemCard key={idx} $active={selectedRight === idx} onClick={() => setSelectedRight(idx)}>
                  <div style={{display:'flex', gap:'10px', alignItems:'center'}}>
                    <span style={{fontSize:'0.7rem', background:'#334155', padding:'2px 6px', borderRadius:'4px'}}>#{idx+1}</span>
                    <span style={{fontSize:'0.85rem'}}>{name}</span>
                  </div>
                </ItemCard>
              ))}
              {localQueue.length === 0 && (
                <div style={{textAlign:'center', marginTop:'3rem', color:'#475569'}}>
                  <ListChecks size={40} style={{opacity:0.2, marginBottom:'1rem'}}/>
                  <p style={{fontSize:'0.8rem'}}>隊列為空，請從左側加入影片</p>
                </div>
              )}
            </ScrollList>
          </Panel>
        </Layout>

        <SlaveTrack>
          {stats.slaves.map((s: any) => (
            <SlaveCard key={s.id} $busy={s.busy}>
              <div style={{display:'flex', justifyContent:'space-between', marginBottom:'0.5rem'}}>
                <Cpu size={14} color={s.busy ? '#fb923c' : '#10b981'} />
                <span style={{fontSize:'0.6rem', color:'#64748b'}}>{s.id}</span>
              </div>
              {s.busy && s.stats ? (
                <div style={{fontSize:'0.8rem', fontWeight:'bold', color:'#fb923c'}}>{s.stats.speed} @ {s.stats.fps} FPS</div>
              ) : <div style={{fontSize:'0.7rem', color:'#475569'}}>IDLE</div>}
            </SlaveCard>
          ))}
        </SlaveTrack>

        <FloatingSubmit 
          disabled={localQueue.length === 0}
          onClick={() => { ws.current?.send(JSON.stringify({ type: 'ADD_TO_QUEUE', filenames: localQueue })); setLocalQueue([]); }}
        >
          <Send size={18} /> 部署批次任務 ({localQueue.length})
        </FloatingSubmit>
      </AppContainer>
    </>
  );
}
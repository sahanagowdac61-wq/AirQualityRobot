import { useEffect, useState } from 'react'
import { database, auth } from './firebase';
import { ref, onValue } from 'firebase/database';
import { signInAnonymously } from 'firebase/auth';
const pages = ['Dashboard', 'Robot Control', 'Air Quality Map', 'Sensor Monitoring', 'Alerts', 'Analytics', 'Settings']

const sensors = [
  { key: 'aqi', name: 'AQI', unit: '', color: '#f0b70d', base: 85, jitter: 3 },
  { key: 't', name: 'Temperature', unit: '°C', color: '#2678f3', base: 31.6, jitter: 0.3 },
  { key: 'h', name: 'Humidity', unit: '%', color: '#3cc3f5', base: 53.6, jitter: 0.8 },
  { key: 'gas', name: 'Gas (MQ-135)', unit: 'ppm', color: '#a98bfa', base: 461, jitter: 12 },
  { key: 'p25', name: 'PM2.5', unit: 'µg/m³', color: '#f0b70d', base: 29.5, jitter: 1 },
  { key: 'p10', name: 'PM10', unit: 'µg/m³', color: '#f0b70d', base: 50, jitter: 1.5 },
]

type History = Record<string, number[]>
type Alert = { title: string; place: string; time: string }

const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

function nextHistory(old: History): History {
  const result: History = {}
  for (const s of sensors) {
    const list = old[s.key] ?? [s.base]
    const last = list[list.length - 1]
    const value = last + (Math.random() - 0.5) * s.jitter * 2 + (s.base - last) * 0.1
    result[s.key] = [...list, value].slice(-30)
  }
  return result
}

function startHistory(): History {
  let h: History = {}
  for (let i = 0; i < 30; i++) h = nextHistory(h)
  return h
}

function Chart({ data, color }: { data: number[]; color: string }) {
  const low = Math.min(...data) * 0.95
  const high = Math.max(...data) * 1.05
  const points = data
    .map((v, i) => `${(i * 400) / (data.length - 1)},${150 - ((v - low) / (high - low)) * 140}`)
    .join(' ')
  return (
    <svg viewBox="0 0 400 170" preserveAspectRatio="none">
      <polygon points={`0,170 ${points} 400,170`} fill={color} opacity="0.18" />
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.5" />
    </svg>
  )
}

export default function App() {
  useEffect(() => {
  signInAnonymously(auth).catch((error) => {
    console.error('Firebase sign-in failed:', error);
  });
}, []);
  const [liveSensorData, setLiveSensorData] = useState<any>(null);
 useEffect(() => {
  const sensorRef = ref(database, 'sensorData');

  const unsubscribe = onValue(sensorRef, (snapshot) => {
    if (snapshot.exists()) {
      setLiveSensorData(snapshot.val());
    } else {
      setLiveSensorData(null);
    }
  });

  return () => unsubscribe();
}, []);
  const [page, setPage] = useState('Dashboard')
  const [history, setHistory] = useState<History>(startHistory)
  const [command, setCommand] = useState('Stopped')
  const [limit, setLimit] = useState(500)
  const [alerts, setAlerts] = useState<Alert[]>([
    { title: 'High gas concentration', place: 'Kitchen', time: '10:42' },
    { title: 'Poor indoor air quality', place: 'Living Room', time: '10:15' },
  ])

  useEffect(() => {
    const timer = setInterval(() => setHistory(nextHistory), 3000)
    return () => clearInterval(timer)
  }, [])

  const latest = (key: string): number => {
  if (liveSensorData) {
    const keyMap: Record<string, string[]> = {
      aqi: ['aqi'],
      t: ['temperature', 'temp', 't'],
      h: ['humidity', 'h'],
      gas: ['gas', 'mq135', 'gasPpm'],
      p25: ['pm25', 'pm2_5', 'p25'],
      p10: ['pm10', 'p10'],
    };

    for (const firebaseKey of keyMap[key] || []) {
      const value = Number(liveSensorData[firebaseKey]);
      if (liveSensorData[firebaseKey] !== undefined && Number.isFinite(value)) {
        return value;
      }
    }
  }

  return 0;
};
  const gasHigh = latest('gas') > limit

  useEffect(() => {
    if (gasHigh) {
      setAlerts((a) => [{ title: 'High gas concentration', place: 'Kitchen', time: now() }, ...a].slice(0, 8))
    }
  }, [gasHigh])

  const aqi = latest('aqi')
  const level = (v: number) => (v <= 50 ? 'Good' : v <= 100 ? 'Moderate' : 'Poor')
  const levelColor = (v: number) => (v <= 50 ? '#22b45a' : v <= 100 ? '#f0b70d' : '#ef4444')

  const alertList = alerts.map((a, i) => (
    <div className="row" key={i}>
      {a.title}
      <br />
      <small>{a.place}, {a.time}</small>
    </div>
  ))

  return (
    <div className="app">
      <style>{css}</style>
      <aside>
        <h2>AirSense Bot</h2>
        <small>Smart indoor air quality monitoring</small>
        <nav>
          {pages.map((p) => (
            <button key={p} className={p === page ? 'on' : ''} onClick={() => setPage(p)}>
              {p}{p === 'Alerts' ? ` (${alerts.length})` : ''}
            </button>
          ))}
        </nav>
      </aside>

      <main>
        <header>
          <h1>{page}</h1>
         <header>
  <h1>{page}</h1>
  <span className="badge">
    {liveSensorData ? 'FIREBASE CONNECTED' : 'WAITING FOR SENSOR DATA'}
  </span>
</header>
        </header>

        {page === 'Dashboard' && (
          <>
            <div className="grid">
              {[['Robot', 'Online'], ['Battery', '78%'], ['Wi-Fi', 'Demo link'], ['Monitoring', 'Active'], ['Last update', now()]].map(([name, value]) => (
                <div className="card" key={name}><small>{name}</small><br /><b>{value}</b></div>
              ))}
            </div>
            <div className="grid wide">
              {sensors.map((s) => (
                <div className="card" key={s.key}>
                  <small>{s.name}</small>
                  <div className="value" style={{ color: s.color }}>
                    {liveSensorData ? latest(s.key).toFixed(s.key === 'aqi' || s.key === 'gas' ? 0 : 1) : '--'} <small>{s.unit}</small>
                  </div>
                  {s.key === 'aqi' && level(aqi)}
                </div>
              ))}
            </div>
            <div className="grid wide">
              <div className="card"><h2>AQI, recent readings</h2><Chart data={history.aqi} color="#2678f3" /></div>
              <div className="card"><h2>Recent alerts</h2>{alertList}</div>
            </div>
          </>
        )}

        {page === 'Robot Control' && (
          <div className="card">
            <div className="pad">
              <span /><button onClick={() => setCommand('Forward')}>▲</button><span />
              <button onClick={() => setCommand('Left')}>◀</button>
              <button onClick={() => setCommand('Stopped')}>Stop</button>
              <button onClick={() => setCommand('Right')}>▶</button>
              <span /><button onClick={() => setCommand('Reverse')}>▼</button>
            </div>
            <p>Command: <b>{command}</b></p>
          </div>
        )}

        {page === 'Air Quality Map' && (
          <div className="grid wide">
            {([['Kitchen', 1.35], ['Living Room', 1], ['Bedroom', 0.6], ['Study', 0.75]] as const).map(([room, factor]) => (
              <div className="card" key={room} style={{ borderColor: levelColor(aqi * factor) }}>
                <b>{room}</b>
                <div className="value" style={{ color: levelColor(aqi * factor) }}>{Math.round(aqi * factor)}</div>
                {level(aqi * factor)}
              </div>
            ))}
          </div>
        )}

        {page === 'Sensor Monitoring' && (
          <div className="grid wide">
            {sensors.map((s) => (
              <div className="card" key={s.key}><h2>{s.name}</h2><Chart data={history[s.key]} color={s.color} /></div>
            ))}
          </div>
        )}

        {page === 'Alerts' && <div className="card">{alertList}</div>}

       {page === 'Analytics' && liveSensorData && (
          <div className="grid wide">
            {sensors.map((s) => (
              <div className="card" key={s.key}>
                <small>Average {s.name}</small>
                <div className="value">{latest(s.key).toFixed(1)}</div>
                <small>Live reading from Firebase</small>
              </div>
            ))}
          </div>
        )}
{page === 'Analytics' && !liveSensorData && <div className="card">Waiting for sensor data...</div>}
        {page === 'Settings' && (
          <div className="card">
            <h2>Gas alert limit: {limit} ppm</h2>
            <input type="range" min="300" max="700" value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
          </div>
        )}
      </main>
    </div>
  )
}

const css = `
* { box-sizing: border-box; }
body { margin: 0; background: #0b1529; color: #eef3ff; font: 15px 'Segoe UI', sans-serif; }
#root { width: 100%; max-width: none; margin: 0; text-align: left; }
.app { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }
aside { background: #0e1a33; padding: 20px 16px; border-right: 1px solid #22345a; }
h1, h2 { color: #eef3ff; margin: 0 0 12px; } h2 { font-size: 18px; } h1 { font-size: 28px; }
small { color: #9fb0d0; }
nav { display: grid; gap: 4px; margin-top: 20px; }
button { font: inherit; color: #eef3ff; background: #14223f; border: 1px solid #22345a; border-radius: 10px; padding: 11px 14px; cursor: pointer; }
nav button { text-align: left; background: none; border: 0; } nav button.on { background: #2678f3; }
main { padding: 28px; min-width: 0; }
header { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
.badge { color: #f0b70d; background: #2d2a22; border-radius: 20px; padding: 7px 14px; align-self: start; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px; margin-bottom: 16px; }
.grid.wide { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.card { background: #14223f; border: 1px solid #22345a; border-radius: 16px; padding: 18px; }
.value { font-size: 40px; font-weight: 700; }
.row { padding: 9px 0; border-bottom: 1px solid #22345a; }
.pad { display: grid; grid-template-columns: repeat(3, 80px); gap: 8px; }
svg { width: 100%; height: 170px; }
input { width: 100%; }
`

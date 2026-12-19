
import { useEffect, useState } from 'react'
import { database, auth } from './firebase'
import { ref, onValue, set } from 'firebase/database'
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth'

const pages = ['Dashboard', 'Robot Control', 'Sensor Monitoring', 'Alerts', 'Analytics', 'Settings']

const sensors = [
  { key: 'aqi', fields: ['aqi'], name: 'AQI', unit: '', color: '#f0b70d' },
  { key: 't', fields: ['temperature', 'temp', 't'], name: 'Temperature', unit: '°C', color: '#2678f3' },
  { key: 'h', fields: ['humidity', 'h'], name: 'Humidity', unit: '%', color: '#3cc3f5' },
  { key: 'gas', fields: ['gas', 'mq135', 'gasPpm'], name: 'Gas (MQ-135)', unit: 'ppm', color: '#a98bfa' },
  { key: 'p25', fields: ['pm25', 'pm2_5', 'p25'], name: 'PM2.5', unit: 'µg/m³', color: '#f0b70d' },
  { key: 'p10', fields: ['pm10', 'p10'], name: 'PM10', unit: 'µg/m³', color: '#f0b70d' },
]

type Reading = Record<string, number | undefined>
type History = Record<string, number[]>
type Alert = { title: string; time: string }
const now = () => new Date().toLocaleTimeString()

function toReading(data: Record<string, unknown>): Reading {
  const result: Reading = {}
  for (const s of sensors) {
    const field = s.fields.find((f) => data[f] !== undefined && Number.isFinite(Number(data[f])))
    if (field) result[s.key] = Number(data[field])
  }
  return result
}

function Chart({ data = [], color }: { data?: number[]; color: string }) {
  if (data.length < 2) return <p>Waiting for more readings...</p>
  const low = Math.min(...data)
  const range = Math.max(...data) - low || 1
  const points = data
    .map((v, i) => `${(i * 400) / (data.length - 1)},${150 - ((v - low) / range) * 140}`)
    .join(' ')
  return (
    <svg viewBox="0 0 400 170" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.5" />
    </svg>
  )
}

export default function App() {
  const [page, setPage] = useState('Dashboard')
  const [live, setLive] = useState<Reading | null>(null)
  const [history, setHistory] = useState<History>({})
  const [updated, setUpdated] = useState('--')
  const [error, setError] = useState('')
  const [mode, setMode] = useState('Auto')
  const [command, setCommand] = useState('Stopped')
  const [limit, setLimit] = useState(500)
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [areas, setAreas] = useState<string[]>([])
  const [newArea, setNewArea] = useState('')
  
 useEffect(() => {
  let stopData = () => {}
  let stopRooms = () => {}

  const stopAuth = onAuthStateChanged(auth, (user) => {
    if (!user) return

    stopData()
    stopRooms()

    stopRooms = onValue(
      ref(database, `customerMappings/${user.uid}/rooms`),
      (snapshot) => {
       const defaultRooms = [
  'Living Room',
  'Bedroom',
  'Kitchen',
  'Bathroom',
  'Hall',
  'Office',
]

const savedRooms = snapshot.val()

const currentRooms = Array.isArray(savedRooms)
  ? savedRooms.filter((room): room is string => typeof room === 'string')
  : []

const mergedRooms = [...currentRooms]

defaultRooms.forEach((room) => {
  if (!mergedRooms.some((saved) => saved.toLowerCase() === room.toLowerCase())) {
    mergedRooms.push(room)
  }
})

setAreas(mergedRooms)

if (mergedRooms.length !== currentRooms.length) {
  set(ref(database, `customerMappings/${user.uid}/rooms`), mergedRooms)
}
      },
      (e) => setError(e.message),
    )

    stopData = onValue(
      ref(database, 'sensorData'),
      (snapshot) => {
        if (!snapshot.exists()) {
          setLive(null)
          return
        }

        const reading = toReading(snapshot.val())
        setLive(reading)
        setUpdated(now())

        setHistory((old) => {
          const next = { ...old }
          for (const [key, value] of Object.entries(reading)) {
            if (value !== undefined) next[key] = [...(next[key] ?? []), value].slice(-30)
          }
          return next
        })
      },
      (e) => setError(e.message),
    )
  })

  signInAnonymously(auth).catch((e) => setError(e.message))

  return () => {
    stopAuth()
    stopData()
    stopRooms()
  }
}, [])

  const gas = live?.gas
  const gasHigh = gas !== undefined && gas > limit

  useEffect(() => {
    if (gasHigh) {
      setAlerts((a) => [{ title: 'High gas concentration', time: now() }, ...a].slice(0, 8))
    }
  }, [gasHigh])

  const show = (key: string) => {
    const value = live?.[key]
    if (value === undefined) return '--'
    return value.toFixed(key === 'aqi' || key === 'gas' ? 0 : 1)
  }

  const alertList = alerts.length === 0 ? <p>No alerts</p> : alerts.map((a, i) => (
    <div className="row" key={i}>
      {a.title}
      <br />
      <small>{a.time}</small>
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
          <span className="badge">{live ? `LAST UPDATE ${updated}` : 'WAITING FOR SENSOR DATA'}</span>
        </header>
        {error && <div className="card">Firebase error: {error}</div>}

        {page === 'Dashboard' && (
          <>
          {gasHigh && (
  <div style={{
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
    padding: '20px',
    marginBottom: '18px',
    border: '2px solid #f0b70d',
    borderRadius: '14px',
    background: '#fff7d6',
    color: '#805500'
  }}>
    <span style={{ fontSize: '65px', lineHeight: 1 }}>
      ⚠️
    </span>
    <div>
      <h2 style={{ margin: 0 }}>WARNING: HIGH GAS CONCENTRATION!</h2>
      <p style={{ marginBottom: 0 }}>
        Gas reading has exceeded the configured safety limit.
        Please check the environment immediately.
      </p>
    </div>
  </div>
)}
            <div className="grid">
              {sensors.map((s) => (
                <div className="card" key={s.key}>
                  <small>{s.name}</small>
                  <div className="value" style={{ color: s.color }}>
                    {show(s.key)} <small>{s.unit}</small>
                  </div>
                </div>
              ))}
            </div>
            <div className="grid">
              <div className="card"><h2>AQI, recent readings</h2><Chart data={history.aqi} color="#2678f3" /></div>
              <div className="card"><h2>Recent alerts</h2>{alertList}</div>
            </div>
          </>
        )}

        {page === 'Robot Control' && (
          
          <div className="card">
          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
  <button onClick={() => setMode('Auto')}>AUTO MODE</button>
  <button onClick={() => setMode('Manual')}>MANUAL MODE</button>
</div>
<p>Current Mode: <b>{mode}</b></p>
            <p><small>Preview only: commands are not sent to the robot yet.</small></p>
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

        {page === 'Sensor Monitoring' && (
          <div className="grid">
            {sensors.map((s) => (
              <div className="card" key={s.key}><h2>{s.name}</h2><Chart data={history[s.key]} color={s.color} /></div>
            ))}
          </div>
        )}

        {page === 'Alerts' && <div className="card">{alertList}</div>}

        {page === 'Analytics' && (
          <div className="grid">
            {sensors.map((s) => {
              const list = history[s.key] ?? []
              return (
                <div className="card" key={s.key}>
                  <small>Average {s.name}</small>
                  <div className="value">
                    {list.length ? (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1) : '--'}
                  </div>
                  <small>Peak {list.length ? Math.max(...list).toFixed(1) : '--'}</small>
                </div>
              )
            })}
          </div>
        )}

        {page === 'Settings' && (
          <div className="card">
            <h2>Gas alert limit: {limit} ppm</h2>
            <input type="range" min="300" max="700" value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
          
          <h3>Customer Room Setup</h3>
<input
  type="text"
  placeholder="Enter room name"
  value={newArea}
  onChange={(e) => setNewArea(e.target.value)}
/>

<button
 onClick={() => {
  const room = newArea.trim()
  const user = auth.currentUser

  if (room && user && !areas.includes(room)) {
    const updatedAreas = [...areas, room]
    setAreas(updatedAreas)
    set(ref(database, `customerMappings/${user.uid}/rooms`), updatedAreas)
    setNewArea('')
  }
}}
>
  Add Room
</button>

{areas.map((area) => (
  <p key={area}>📍 {area}</p>
))}
        </div>
        )}
      </main>
    </div>
  )
}

const css = `
* { box-sizing: border-box; }
body { margin: 0; background: #050608; color: #eef3ff; font: 15px 'Segoe UI', sans-serif; }
#root { width: 100%; max-width: none; margin: 0; text-align: left; }
.app { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }
aside { background: #0b0d11; padding: 20px 16px; border-right: 1px solid #1c2028; }
h1, h2 { color: #eef3ff; margin: 0 0 12px; } h2 { font-size: 18px; } h1 { font-size: 28px; }
small { color: #9aa3b2; }
nav { display: grid; gap: 4px; margin-top: 20px; }
button { font: inherit; color: #eef3ff; background: #11141a; border: 1px solid #1c2028; border-radius: 10px; padding: 11px 14px; cursor: pointer; }
nav button { text-align: left; background: none; border: 0; } nav button.on { background: #2678f3; }
main { padding: 28px; min-width: 0; }
header { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
.badge { color: #f0b70d; background: #221f16; border-radius: 20px; padding: 7px 14px; align-self: start; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin-bottom: 16px; }
.card { background: #11141a; border: 1px solid #1c2028; border-radius: 16px; padding: 18px; }
.value { font-size: 40px; font-weight: 700; }
.row { padding: 9px 0; border-bottom: 1px solid #1c2028; }
.pad { display: grid; grid-template-columns: repeat(3, 80px); gap: 8px; }
svg { width: 100%; height: 170px; }
input { width: 100%; }
`

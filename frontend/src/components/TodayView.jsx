import { useState, useEffect } from 'react'
import { getToday, postAction, patchToday, createLeave, deleteLeave, getLeaves } from '../api'
import './TodayView.css'
import { todayBS, BS_MONTHS_EN } from '../utils/nepaliDate'

// ── Time Entry Row with inline edit ──────────────────────────────
function TimeEntryRow({ fieldKey, label, value, onSave }) {
  const [editing,  setEditing]  = useState(false)
  const [inputVal, setInputVal] = useState('')

  const formatTime = (timeStr) => {
    if (!timeStr) return '—'
    const [h, m] = timeStr.split(':').map(Number)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const hour = h % 12 || 12
    return `${hour}:${String(m).padStart(2, '0')} ${ampm}`
  }

  const handleEdit = () => {
    setInputVal(value ? value.slice(0, 5) : '')
    setEditing(true)
  }

  const handleSave = async () => {
    await onSave(fieldKey, inputVal)
    setEditing(false)
  }

  const handleClear = async () => {
    await onSave(fieldKey, null)
    setEditing(false)
  }

  return (
    <div className="time-entry">
      <span className="time-label">{label}</span>
      {editing ? (
        <div className="time-edit-row">
          <input
            type="time"
            className="time-picker"
            value={inputVal}
            onChange={e => setInputVal(e.target.value)}
          />
          <button className="btn btn-green btn-sm" onClick={handleSave}>✓</button>
          <button className="btn btn-gray btn-sm" onClick={handleClear}>✕ Clear</button>
          <button className="btn btn-gray btn-sm" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      ) : (
        <div className="time-edit-row">
          <span className="time-value">{formatTime(value)}</span>
          <button className="btn btn-gray btn-sm" onClick={handleEdit}>✏️</button>
        </div>
      )}
    </div>
  )
}

// ── Main TodayView ────────────────────────────────────────────────
function TodayView() {
  const [log,           setLog]           = useState(null)
  const [loading,       setLoading]       = useState(true)
  const [error,         setError]         = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [manualTimes,   setManualTimes]   = useState({
    sign_in: '', lunch_start: '', lunch_end: '', sign_out: ''
  })
  const [extraBreak,       setExtraBreak]       = useState('')
  const [extraBreakSaving, setExtraBreakSaving] = useState(false)
  const [breakStart,       setBreakStart]       = useState('')
  const [breakEnd,         setBreakEnd]         = useState('')

  // ── Leave state ───────────────────────────────────────────────
  const [todayLeave,     setTodayLeave]     = useState(null)   // existing leave for today
  const [showLeaveForm,  setShowLeaveForm]  = useState(false)
  const [leaveType,      setLeaveType]      = useState('paid_full')
  const [leaveNote,      setLeaveNote]      = useState('')
  const [leaveSaving,    setLeaveSaving]    = useState(false)
  const [leaveError,     setLeaveError]     = useState(null)

  useEffect(() => {
    fetchToday()
    fetchTodayLeave()
  }, [])

  const fetchToday = async () => {
    try {
      setLoading(true)
      const res = await getToday()
      setLog(res.data)
      setExtraBreak(res.data.extra_break_minutes > 0 ? String(res.data.extra_break_minutes) : '')
    } catch {
      setError("Failed to load today's log.")
    } finally {
      setLoading(false)
    }
  }

  const fetchTodayLeave = async () => {
    try {
      const today = new Date()
      const res = await getLeaves(today.getFullYear(), today.getMonth() + 1)
      const todayStr = today.toISOString().slice(0, 10)
      const existing = res.data.find(l => l.date === todayStr) || null
      setTodayLeave(existing)
    } catch {
      // non-critical
    }
  }

  const handleAction = async (action) => {
    try {
      setActionLoading(true)
      setError(null)
      const time = manualTimes[action] || null
      const res  = await postAction(action, time)
      setLog(res.data)
      setManualTimes(prev => ({ ...prev, [action]: '' }))
    } catch {
      setError('Failed to record action. Please try again.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleTimeEdit = async (field, value) => {
    try {
      setError(null)
      const res = await patchToday({ [field]: value || null })
      setLog(res.data)
    } catch {
      setError('Failed to update time.')
    }
  }

  const handleExtraBreakSave = async (overrideMinutes) => {
    const mins = overrideMinutes !== undefined
      ? overrideMinutes
      : parseInt(extraBreak, 10)
    if (isNaN(mins) || mins < 0) return
    try {
      setExtraBreakSaving(true)
      setError(null)
      const res = await patchToday({ extra_break_minutes: mins })
      setLog(res.data)
      setExtraBreak(mins > 0 ? String(mins) : '')
    } catch {
      setError('Failed to update extra break.')
    } finally {
      setExtraBreakSaving(false)
    }
  }

  const handleBreakTimestamp = async () => {
    if (!breakStart || !breakEnd) return
    const [sh, sm] = breakStart.split(':').map(Number)
    const [eh, em] = breakEnd.split(':').map(Number)
    const duration = (eh * 60 + em) - (sh * 60 + sm)
    if (duration <= 0) return
    const current = parseInt(extraBreak, 10) || 0
    const newTotal = current + duration
    setBreakStart('')
    setBreakEnd('')
    await handleExtraBreakSave(newTotal)
  }

  const handleLeaveSubmit = async () => {
    setLeaveError(null)
    setLeaveSaving(true)
    try {
      const reqHours = log?.required_hours || 8
      const [type, duration] = leaveType.split('_')
      const hours = duration === 'full' ? reqHours : reqHours / 2
      const todayStr = new Date().toISOString().slice(0, 10)
      await createLeave({ date: todayStr, leave_type: type, hours, note: leaveNote })
      setShowLeaveForm(false)
      setLeaveNote('')
      await fetchTodayLeave()
    } catch (err) {
      setLeaveError(err.response?.data?.error || 'Failed to record leave.')
    } finally {
      setLeaveSaving(false)
    }
  }

  const handleLeaveDelete = async () => {
    if (!todayLeave) return
    try {
      await deleteLeave(todayLeave.id)
      setTodayLeave(null)
    } catch {
      setError('Failed to remove leave.')
    }
  }

  // ── Helpers ────────────────────────────────────────────────────
  const formatTime = (timeStr) => {
    if (!timeStr) return '—'
    const [h, m] = timeStr.split(':').map(Number)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const hour = h % 12 || 12
    return `${hour}:${String(m).padStart(2, '0')} ${ampm}`
  }

  const formatMinutes = (mins) => {
    if (mins === null || mins === undefined) return '—'
    const h = Math.floor(Math.abs(mins) / 60)
    const m = Math.floor(Math.abs(mins) % 60)
    return `${h}h ${String(m).padStart(2, '0')}m`
  }

  const getDiffClass = (mins) => {
    if (mins === null || mins === undefined) return ''
    if (mins > 0) return 'text-over'
    if (mins < 0) return 'text-under'
    return 'text-exact'
  }

  const getBadgeClass = (status) => {
    const map = {
      not_started: 'badge-not-started',
      working:     'badge-working',
      in_lunch:    'badge-in-lunch',
      complete:    'badge-complete',
    }
    return `badge ${map[status] || 'badge-not-started'}`
  }

  const getStatusLabel = (status) => {
    const map = {
      not_started: 'Not Started',
      working:     'Working',
      in_lunch:    'In Lunch',
      complete:    'Complete',
    }
    return map[status] || status
  }

  // ── Action button + time picker ────────────────────────────────
  const ActionRow = ({ action, label, btnClass }) => (
    <div className="action-item">
      <input
        type="time"
        className="time-picker"
        value={manualTimes[action]}
        onChange={e => setManualTimes(prev => ({ ...prev, [action]: e.target.value }))}
      />
      <button
        className={`btn ${btnClass} action-btn`}
        onClick={() => handleAction(action)}
        disabled={actionLoading}
      >
        {label}
      </button>
    </div>
  )

  const renderActions = () => {
    if (!log) return null
    const { status, sign_in, lunch_start, lunch_end } = log

    // Step 1 — not signed in yet
    if (status === 'not_started') return (
      <ActionRow action="sign_in" label="✅ Sign In" btnClass="btn-green" />
    )

    // Step 2 — signed in, show lunch section + sign out
    if (status === 'working') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* Lunch sub-section — only show Start if not started, show End if started */}
        <div>
          <p className="card-hint" style={{ marginBottom: '0.5rem' }}>
            🍽️ Lunch
          </p>
          <div className="action-row">
            {!lunch_start ? (
              <ActionRow action="lunch_start" label="Start Lunch" btnClass="btn-orange" />
            ) : !lunch_end ? (
              <ActionRow action="lunch_end" label="End Lunch" btnClass="btn-blue" />
            ) : (
              <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                ✓ Lunch recorded
              </span>
            )}
          </div>
        </div>
        {/* Sign out — always available once signed in */}
        <div>
          <p className="card-hint" style={{ marginBottom: '0.5rem' }}>🚪 Done for the day?</p>
          <ActionRow action="sign_out" label="Sign Out" btnClass="btn-red" />
        </div>
      </div>
    )

    // Step 3 — in lunch (lunch started but not ended) — keep sign out available too
    if (status === 'in_lunch') return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div>
          <p className="card-hint" style={{ marginBottom: '0.5rem' }}>🍽️ Lunch</p>
          <ActionRow action="lunch_end" label="End Lunch" btnClass="btn-blue" />
        </div>
        <div>
          <p className="card-hint" style={{ marginBottom: '0.5rem' }}>🚪 Done for the day?</p>
          <ActionRow action="sign_out" label="Sign Out" btnClass="btn-red" />
        </div>
      </div>
    )

    if (status === 'complete') return (
      <div className="complete-msg">🎉 Day complete! See your summary below.</div>
    )
  }

  // ── Render ─────────────────────────────────────────────────────
  if (loading) return <div className="loading">Loading today's log...</div>

  if (error && !log) return (
    <div className="today-view">
      <div className="error">{error}</div>
      <p style={{ padding: '1rem', color: '#666' }}>Make sure the Django server is running.</p>
    </div>
  )

  return (
    <div className="today-view">

      {error && <div className="error">{error}</div>}

      {/* Header */}
      <div className="today-header">
        <div>
          <h1 className="today-title">Today</h1>
          <p className="today-date">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
            })}
          </p>
          <p className="today-date-bs">
            {`${BS_MONTHS_EN[todayBS().month - 1]} ${todayBS().day}, ${todayBS().year} BS`}
          </p>
        </div>
        {log && (
          <span className={getBadgeClass(log.status)}>
            {getStatusLabel(log.status)}
          </span>
        )}
      </div>

      {/* Leave card */}
      {todayLeave ? (
        <div className="card" style={{ borderLeft: '4px solid var(--color-orange, #f97316)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>
                {todayLeave.leave_type === 'paid' ? '🟢 Paid Leave' : '🔴 Unpaid Leave'}
                {' — '}
                {todayLeave.hours >= (log?.required_hours || 8) ? 'Full Day' : 'Half Day'}
              </strong>
              {todayLeave.note && <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>{todayLeave.note}</p>}
            </div>
            <button className="btn btn-red btn-sm" onClick={handleLeaveDelete}>✕ Remove</button>
          </div>
        </div>
      ) : (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0 }}>Leave</h2>
            <button
              className="btn btn-gray btn-sm"
              onClick={() => setShowLeaveForm(v => !v)}
            >
              {showLeaveForm ? '✕ Cancel' : '＋ Mark Leave'}
            </button>
          </div>
          {showLeaveForm && (
            <div style={{ marginTop: '1rem' }}>
              {leaveError && <div className="error">{leaveError}</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxWidth: 320 }}>
                <div className="form-group">
                  <label className="form-label">Leave Type</label>
                  <select
                    className="form-input"
                    value={leaveType}
                    onChange={e => setLeaveType(e.target.value)}
                  >
                    <option value="paid_full">Paid Leave — Full Day</option>
                    <option value="paid_half">Paid Leave — Half Day</option>
                    <option value="unpaid_full">Unpaid Leave — Full Day</option>
                    <option value="unpaid_half">Unpaid Leave — Half Day</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Note (optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Doctor appointment"
                    value={leaveNote}
                    onChange={e => setLeaveNote(e.target.value)}
                  />
                </div>
                <button
                  className="btn btn-green"
                  onClick={handleLeaveSubmit}
                  disabled={leaveSaving}
                >
                  {leaveSaving ? 'Saving...' : 'Save Leave'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action Buttons */}
      <div className="card">
        <h2>Record Time</h2>
        <p className="card-hint">Set a time manually or leave blank to use current time.</p>
        <div className="actions-container">
          {renderActions()}
          {actionLoading && <p className="saving-text">Saving...</p>}
        </div>
      </div>

      {/* Time Entries */}
      <div className="card">
        <h2>Time Entries</h2>
        <div className="time-grid">
          {[
            { key: 'sign_in',     label: '🟢 Sign In'     },
            { key: 'lunch_start', label: '🍽️ Lunch Start' },
            { key: 'lunch_end',   label: '💼 Lunch End'   },
            { key: 'sign_out',    label: '🔴 Sign Out'    },
          ].map(({ key, label }) => (
            <TimeEntryRow
              key={key}
              fieldKey={key}
              label={label}
              value={log?.[key]}
              onSave={handleTimeEdit}
            />
          ))}
        </div>
      </div>

      {/* Summary */}
      <div className="card">
        <h2>Summary</h2>
        <div className="summary-grid">
          <div className="summary-item">
            <span className="summary-label">Required Hours</span>
            <span className="summary-value">{log?.required_hours}h</span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Worked</span>
            <span className="summary-value">{formatMinutes(log?.worked_minutes)}</span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Lunch Taken</span>
            <span className="summary-value">{formatMinutes(log?.actual_lunch_minutes)}</span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Lunch Allowance</span>
            <span className="summary-value">{log?.lunch_duration_minutes}m</span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Lunch +/-</span>
            <span className={`summary-value ${getDiffClass(log?.lunch_difference_minutes)}`}>
              {log?.lunch_difference_formatted || '—'}
            </span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Extra Break</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {/* Running total */}
              <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                Total: <strong>{log?.extra_break_minutes || 0} min</strong>
              </span>
              {/* Quick minutes entry */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <input
                  type="number"
                  min="0"
                  max="480"
                  step="1"
                  style={{ width: '4rem', padding: '0.2rem 0.4rem', borderRadius: 4, border: '1px solid var(--border, #d1d5db)' }}
                  value={extraBreak}
                  onChange={e => setExtraBreak(e.target.value)}
                  placeholder="0"
                />
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>min</span>
                <button
                  className="btn btn-gray btn-sm"
                  onClick={() => handleExtraBreakSave()}
                  disabled={extraBreakSaving}
                  title="Set total to this value"
                >
                  {extraBreakSaving ? '...' : '✓'}
                </button>
              </div>
              {/* Timestamp entry */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <input
                  type="time"
                  style={{ padding: '0.2rem 0.4rem', borderRadius: 4, border: '1px solid var(--border, #d1d5db)' }}
                  value={breakStart}
                  onChange={e => setBreakStart(e.target.value)}
                />
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>to</span>
                <input
                  type="time"
                  style={{ padding: '0.2rem 0.4rem', borderRadius: 4, border: '1px solid var(--border, #d1d5db)' }}
                  value={breakEnd}
                  onChange={e => setBreakEnd(e.target.value)}
                />
                <button
                  className="btn btn-gray btn-sm"
                  onClick={handleBreakTimestamp}
                  disabled={extraBreakSaving || !breakStart || !breakEnd}
                  title="Add this break duration to the total"
                >
                  {extraBreakSaving ? '...' : '+ Add'}
                </button>
              </div>
            </div>
          </div>
          <div className="summary-item highlight">
            <span className="summary-label">Over / Under</span>
            <span className={`summary-value large ${getDiffClass(log?.difference_minutes)}`}>
              {log?.difference_formatted || '—'}
            </span>
          </div>
        </div>
      </div>

    </div>
  )
}

export default TodayView
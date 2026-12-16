import { useState, useEffect } from 'react'
import { getProfile, patchProfile, getPublicSettings } from '../api'
import './ProfilePage.css'

const WEEKDAY_LABELS = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
]

function ProfilePage() {
  const [profile,  setProfile]  = useState(null)
  const [settings, setSettings] = useState(null)
  const [loading,  setLoading]  = useState(true)
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState(null)
  const [success,  setSuccess]  = useState(false)
  const [gender,   setGender]   = useState('M')

  useEffect(() => { fetchAll() }, [])

  const fetchAll = async () => {
    try {
      setLoading(true)
      const [profileRes, settingsRes] = await Promise.allSettled([
        getProfile(),
        getPublicSettings(),
      ])
      if (profileRes.status === 'fulfilled') {
        setProfile(profileRes.value.data)
        setGender(profileRes.value.data.profile?.gender || 'M')
      }
      if (settingsRes.status === 'fulfilled') {
        setSettings(settingsRes.value.data)
      }
    } catch {
      setError('Failed to load profile.')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      setError(null)
      setSuccess(false)
      const res = await patchProfile({ gender })
      setProfile(res.data)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch {
      setError('Failed to save profile.')
    } finally {
      setSaving(false)
    }
  }

  // Convert decimal hours (e.g. 7.75) to "7h 45m"
  const fmtHours = (decimalHours) => {
    if (decimalHours === null || decimalHours === undefined) return '—'
    const total = Math.round(Number(decimalHours) * 60)
    const h = Math.floor(total / 60)
    const m = total % 60
    return m === 0 ? `${h}h` : `${h}h ${m}m`
  }

  const genderLabel = (g) => ({ M: 'Male', F: 'Female', O: 'Other' }[g] || g)

  // Resolve the effective weekend days for this user
  const weekendDay1 = profile?.weekend_day_1 ?? settings?.weekend_day_1
  const weekendDay2 = profile?.weekend_day_2 ?? settings?.weekend_day_2
  const weekendLabel = (d1, d2) => {
    if (d1 === null || d1 === undefined) return '—'
    return `${WEEKDAY_LABELS[d1]} & ${WEEKDAY_LABELS[d2]}`
  }
  const hasCustomWeekend = profile?.weekend_day_1 !== null && profile?.weekend_day_1 !== undefined

  if (loading) return <div className="loading">Loading profile...</div>

  return (
    <div className="profile-view">

      <div className="profile-header">
        <h1 className="profile-title">My Profile</h1>
        <p className="profile-subtitle">Manage your account settings</p>
      </div>

      {error   && <div className="error">{error}</div>}
      {success && <div className="success">Profile saved successfully.</div>}

      {/* Account Info */}
      <div className="card">
        <h2>Account Info</h2>
        <div className="profile-grid">

          <div className="profile-item">
            <span className="profile-label">Username</span>
            <span className="profile-value">{profile?.username}</span>
          </div>

          <div className="profile-item">
            <span className="profile-label">Role</span>
            <span className="profile-value">
              {profile?.is_staff
                ? <span className="navbar-badge">Admin</span>
                : 'User'}
            </span>
          </div>

          <div className="profile-item">
            <span className="profile-label">Required Hours / Day</span>
            <span className="profile-value">{fmtHours(profile?.required_hours)}</span>
          </div>

          <div className="profile-item">
            <span className="profile-label">Office Hours</span>
            <span className="profile-value">
              {settings?.office_start && settings?.office_end
                ? `${settings.office_start.slice(0,5)} – ${settings.office_end.slice(0,5)}`
                : '—'}
            </span>
          </div>
          <div className="profile-item">
            <span className="profile-label">Break Duration</span>
            <span className="profile-value">
              {settings?.break_duration_minutes != null
                ? `${settings.break_duration_minutes} min`
                : '—'}
            </span>
          </div>

        </div>
      </div>

      {/* Gender Setting */}
      <div className="card">
        <h2>Personal Settings</h2>
        <p className="card-hint">
            Contact your administrator to update your gender setting.
        </p>
        <div className="profile-grid">
            <div className="profile-item">
            <span className="profile-label">Gender</span>
            <span className="profile-value">
                {{ M: '👨 Male', F: '👩 Female', O: '🧑 Other' }[gender] || '—'}
            </span>
            </div>
        </div>
      </div>

      {/* Holiday Info */}
      <div className="card">
        <h2>Your Holiday Settings</h2>
        <div className="profile-grid">
          <div className="profile-item">
            <span className="profile-label">Weekend Days</span>
            <span className="profile-value">
              {weekendLabel(weekendDay1, weekendDay2)}
              {hasCustomWeekend && (
                <span style={{ fontSize: '0.8em', color: 'var(--text-muted)', marginLeft: '0.4rem' }}>
                  (custom)
                </span>
              )}
            </span>
          </div>
          <div className="profile-item">
            <span className="profile-label">Gender</span>
            <span className="profile-value">{genderLabel(gender)}</span>
          </div>
          <div className="profile-item">
            <span className="profile-label">Women-only Holidays</span>
            <span className="profile-value">
              {gender === 'F'
                ? <span className="text-over">✓ Included</span>
                : <span className="text-under">✗ Not applicable</span>}
            </span>
          </div>
        </div>
      </div>

    </div>
  )
}

export default ProfilePage
import { useState } from 'react'
import { Link } from 'react-router'
import { Alert, Button, Input, Select, Textarea } from '@/components/ui'
import { appointmentLink } from '@/features/customer/CustomerAppointmentList'
import { checkProfile, owned } from './providerApi'
import { Notice, Resource, panel, useProvider, useProviderWrite, useUnsavedWarning } from './ProviderWorkspace'

const fields = [
  ['businessName', 'Business name', 150], ['city', 'City', 100], ['serviceLocation', 'Service area', 200],
  ['publicEmail', 'Public email', 254, 'email'], ['publicPhone', 'Public phone', 40, 'tel'],
]

function ProfileForm({ initial, userId, setProfile }) {
  const [saved, setSaved] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const write = useProviderWrite()
  useUnsavedWarning(dirty)

  function submit(event) {
    event.preventDefault()
    const body = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, value.trim()]))
    if (['businessName', 'city', 'serviceLocation', 'description'].some(key => !body[key])) {
      write.setNotice({ variant: 'error', text: 'Enter a business name, description, city and service area.' })
      return
    }
    for (const optional of ['publicEmail', 'publicPhone']) if (!body[optional]) body[optional] = null
    void write.run(async () => {
      const result = checkProfile(await owned('put', 'profile', userId, { body }), userId)
      setProfile(result)
      setSaved(result)
      setDirty(false)
    }, 'Business profile saved.')
  }

  return <>
    {!saved && <Alert variant="info">Create your business profile first. You can then add services and set working hours.</Alert>}
    <Notice notice={write.notice} />
    <form key={saved?.updatedAt || 'new'} onSubmit={submit} onChange={() => setDirty(true)} className={panel} aria-label="Business profile">
      <p className="type-secondary">The information entered here is public when the profile is active. Your sign-in email stays private unless you enter it as public contact information.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([name, label, maxLength, type]) => <Input key={name} {...{ name, label, maxLength, type }} required={!name.startsWith('public')} defaultValue={saved?.[name] || ''} />)}
        <Select name="status" label="Profile status" defaultValue={saved?.status || 'INACTIVE'}><option value="INACTIVE">Inactive</option><option value="ACTIVE">Active</option></Select>
      </div>
      <Textarea name="description" label="Business description" maxLength={2000} required defaultValue={saved?.description || ''} />
      <div className="flex flex-wrap gap-4"><Button type="submit" loading={write.busy}>{saved ? 'Save profile' : 'Create business profile'}</Button>{saved?.status === 'ACTIVE' && <Link className={appointmentLink} to={`/providers/${saved.id}`}>View public profile</Link>}</div>
    </form>
  </>
}

export default function ProviderProfilePage() {
  const { user, profile, setProfile } = useProvider()
  return <section className="space-y-5"><h1 className="type-page">Business profile</h1><Resource resource={profile} label="business profile">{initial => <ProfileForm initial={initial} userId={user.id} setProfile={setProfile} />}</Resource></section>
}

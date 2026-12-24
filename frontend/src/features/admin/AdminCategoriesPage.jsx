import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, Dialog, Input, Textarea } from '@/components/ui'
import { DirectoryFilters, DirectoryPageControls } from './AdminDirectoryPages'
import { AdminResource, AdminStatus, DataTable, Heading, MutationFeedback, link, useAdminMutation, useAdminResource } from './AdminWorkspace'

const fields = [['q', 'Category name or slug'], ['active', 'Visibility', [['true', 'Active'], ['false', 'Inactive']]]]

function CategoryEditor({ mode, item, close, refresh }) {
  const active = item?.active
  const title = mode === 'create' ? 'Create category' : mode === 'edit' ? 'Edit category' : active ? 'Hide category?' : 'Show category?'
  const [done, setDone] = useState(false)
  const write = useAdminMutation(() => { setDone(true); refresh() })

  function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([field, value]) => [field, value.trim()]))
    const path = item ? `categories/${item.id}` : 'categories'
    const read = item ? path : `categories/by-slug/${encodeURIComponent(values.slug)}`
    if (mode === 'status') {
      void write.run({ method: 'patch', path: `${path}/status`, read, body: { active: !active }, success: 'Category visibility saved.' })
    } else {
      void write.run({ method: item ? 'put' : 'post', path, read, body: values, allowMissing: !item, success: 'Category saved.' })
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !write.busy && !write.blocked) close() }} title={title}
    description={mode === 'status' ? 'This changes public discovery and the categories providers can select.'
      : mode === 'create' ? 'Saving makes this category available in public discovery and provider forms.'
        : 'The slug is a unique identifier used by the service catalog.'}>
    <MutationFeedback write={write} />
    {done ? <Button onClick={close}>Done</Button> : <form className="space-y-4" onSubmit={submit}>
      {mode === 'status' ? <p className="[overflow-wrap:anywhere]">{item.name}</p> : <>
        <Input name="name" label="Category name" required maxLength={100} defaultValue={item?.name} />
        <Input name="slug" label="Category slug" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={item?.slug} helperText="Use lowercase letters, digits and single hyphens." />
        <Textarea name="description" label="Category description" required maxLength={1000} defaultValue={item?.description} />
      </>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={write.busy || write.blocked} onClick={close}>Go back</Button>
        <Button type="submit" loading={write.busy} disabled={write.blocked}>{mode === 'status' ? 'Confirm visibility' : 'Save category'}</Button>
      </div>
    </form>}
  </Dialog>
}

export default function AdminCategoriesPage() {
  const [values, setValues] = useSearchParams()
  const [edit, setEdit] = useState(null)
  const state = useAdminResource('categories', Object.fromEntries([...values].filter(([name]) => ['q', 'active', 'page'].includes(name))))
  return <section className="space-y-5">
    <Heading title="Categories" description="Maintain the service categories used in public discovery and provider forms.">
      <Button onClick={() => setEdit({ mode: 'create' })}>Add category</Button>
    </Heading>
    <DirectoryFilters key={JSON.stringify([...values].filter(([key]) => key !== 'page'))} fields={fields} values={values} onApply={setValues} />
    <AdminResource state={state} label="categories">{data => <>
      <DataTable label="Categories" columns={['Category', 'Visibility', 'Actions']} rows={data.items.map(item => [
        item.id, <><strong>{item.name}</strong><br />{item.slug}<br />{item.description}<br />
          <Link className={link} to={`/admin/services?categoryId=${item.id}`} aria-label={`View services in ${item.name}`}>View services</Link></>,
        <AdminStatus value={item.active ? 'ACTIVE' : 'INACTIVE'} />,
        <div className="flex flex-wrap gap-1">
          <Button variant="ghost" onClick={() => setEdit({ mode: 'edit', item })} aria-label={`Edit ${item.name}`}>Edit</Button>
          <Button variant="ghost" onClick={() => setEdit({ mode: 'status', item })} aria-label={`${item.active ? 'Hide' : 'Show'} ${item.name}`}>{item.active ? 'Hide' : 'Show'}</Button>
        </div>,
      ])} />
      <DirectoryPageControls data={data} values={values} update={setValues} />
    </>}</AdminResource>
    {edit && <CategoryEditor {...edit} close={() => setEdit(null)} refresh={state.retry} />}
  </section>
}

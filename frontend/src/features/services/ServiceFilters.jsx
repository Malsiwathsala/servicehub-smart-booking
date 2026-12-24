import { useEffect, useState } from 'react'
import { Alert, Button, Input, Select, Spinner } from '@/components/ui'
import { validateFilters } from './serviceQueryParams'

export default function ServiceFilters({ query, resetVersion, categories, onApply, onClear }) {
  const [values, setValues] = useState({
    categoryId: query.categoryId, location: query.location, currency: query.currency,
    minPrice: query.minPrice, maxPrice: query.maxPrice, minRating: query.minRating,
  })
  const [errors, setErrors] = useState({})
  const { categoryId, location, currency, minPrice, maxPrice, minRating } = query
  useEffect(() => {
    setValues({ categoryId, location, currency, minPrice, maxPrice, minRating })
    setErrors({})
  }, [categoryId, location, currency, minPrice, maxPrice, minRating, resetVersion])
  const items = categories.data || []
  const unknown = values.categoryId && !items.some(category => category.id === values.categoryId)
  function change(event) {
    const { name, value } = event.target
    setValues(previous => ({ ...previous, [name]: value }))
    setErrors(previous => ({ ...previous, [name]: undefined }))
  }
  function submit(event) {
    event.preventDefault()
    const next = { ...values, location: values.location.trim(), currency: values.currency.trim().toUpperCase() }
    const validation = validateFilters(next)
    setErrors(validation)
    if (Object.keys(validation).length) {
      const first = Object.keys(validation)[0]
      event.currentTarget.elements.namedItem(first)?.focus()
      return
    }
    onApply(next)
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-label="Service filters">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="type-section">Filters</h2>
        <Button variant="ghost" size="sm" onClick={onClear}>Clear all</Button>
      </div>
      {categories.status === 'loading' && <div className="flex items-center gap-2 text-sm text-muted"><Spinner size="sm" /> Loading categories</div>}
      {categories.status === 'error' && (
        <Alert variant="error">Categories could not be loaded. <Button variant="ghost" onClick={categories.retry}>Retry categories</Button></Alert>
      )}
      <Select label="Category" name="categoryId" value={values.categoryId} onChange={change}>
        <option value="">All services</option>
        {unknown && <option value={values.categoryId}>{categories.status === 'success' ? 'Unavailable category' : 'Selected category'}</option>}
        {items.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
      </Select>
      <Input label="Location" name="location" placeholder="e.g. Colombo" maxLength={200} value={values.location} onChange={change} error={errors.location} />
      <Input label="Minimum rating" name="minRating" placeholder="Any rating" inputMode="decimal" maxLength={4} value={values.minRating} onChange={change} error={errors.minRating} helperText="From 1 to 5 stars." />
      <div className="space-y-3 border-t border-line pt-4">
        <h3 className="type-card">Price range</h3>
        <Input label="Currency" name="currency" placeholder="Any currency" maxLength={3} value={values.currency} onChange={change} error={errors.currency} helperText="ISO code, e.g. LKR or USD." />
        <Input label="Minimum price" name="minPrice" inputMode="decimal" placeholder="0.00" value={values.minPrice} onChange={change} error={errors.minPrice} />
        <Input label="Maximum price" name="maxPrice" inputMode="decimal" placeholder="Any amount" value={values.maxPrice} onChange={change} error={errors.maxPrice} />
        <p className="type-caption">Prices are compared as listed, without currency conversion.</p>
      </div>
      {Object.keys(errors).some(key => errors[key]) && <Alert variant="error">Review the highlighted filters.</Alert>}
      <Button type="submit" className="w-full">Apply filters</Button>
    </form>
  )
}

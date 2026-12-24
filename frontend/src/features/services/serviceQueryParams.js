export const PAGE_SIZE = 9
const MAX_PAGE = Math.floor(2147483647 / PAGE_SIZE)
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function isResourceId(value) {
  return typeof value === 'string' && uuidPattern.test(value)
}

const pricePattern = /^\d{1,10}(?:\.\d{1,2})?$/
const ratingPattern = /^(?:[1-4](?:\.\d{1,2})?|5(?:\.0{1,2})?)$/
const currencies = Intl.supportedValuesOf?.('currency')
export const sortOptions = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'price:asc', label: 'Price: low to high' },
  { value: 'price:desc', label: 'Price: high to low' },
  { value: 'name:asc', label: 'Name: A to Z' },
  { value: 'name:desc', label: 'Name: Z to A' },
  { value: 'rating:desc', label: 'Highest rated' },
  { value: 'reviewCount:desc', label: 'Most reviewed' },
]

function validCurrency(value) {
  return /^[A-Z]{3}$/.test(value) && (!currencies || currencies.includes(value))
}

export function validateFilters(values) {
  const errors = {}
  if (values.location.length > 200) errors.location = 'Use up to 200 characters.'
  for (const field of ['minPrice', 'maxPrice']) {
    if (values[field] && !pricePattern.test(values[field])) {
      errors[field] = 'Enter a nonnegative amount with up to 10 digits and 2 decimals.'
    }
  }
  if (!errors.minPrice && !errors.maxPrice && values.minPrice && values.maxPrice &&
      Number(values.minPrice) > Number(values.maxPrice)) {
    errors.maxPrice = 'Maximum price must be at least the minimum price.'
  }
  if (values.currency && !validCurrency(values.currency.toUpperCase())) errors.currency = 'Enter a valid three-letter currency code.'
  if (values.minRating && !ratingPattern.test(values.minRating)) errors.minRating = 'Enter a rating from 1 to 5 with up to two decimals.'
  return errors
}

export function parseServiceQuery(params) {
  let invalid = false
  function read(key, validate, fallback = '') {
    const value = params.get(key)
    if (value == null || value === '') return fallback
    if (!validate(value)) {
      invalid = true
      return fallback
    }
    return value
  }
  const query = {
    q: read('q', value => value.length <= 200).trim(),
    categoryId: read('categoryId', isResourceId).toLowerCase(),
    providerId: read('providerId', isResourceId).toLowerCase(),
    location: read('location', value => value.length <= 200).trim(),
    minPrice: read('minPrice', value => pricePattern.test(value)),
    maxPrice: read('maxPrice', value => pricePattern.test(value)),
    currency: read('currency', value => validCurrency(value.toUpperCase())).toUpperCase(),
    minRating: read('minRating', value => ratingPattern.test(value)),
    sort: read('sort', value => ['createdAt', 'price', 'name', 'rating', 'reviewCount'].includes(value), 'createdAt'),
    direction: read('direction', value => ['asc', 'desc'].includes(value), 'desc'),
    page: Number(read('page', value => /^\d+$/.test(value) && Number(value) <= MAX_PAGE, '0')),
  }
  if (query.minPrice && query.maxPrice && Number(query.minPrice) > Number(query.maxPrice)) {
    invalid = true
    query.minPrice = ''
    query.maxPrice = ''
  }
  return { query, invalid }
}

export function serviceSearchParams(query) {
  const params = new URLSearchParams()
  for (const key of ['q', 'categoryId', 'providerId', 'location', 'minPrice', 'maxPrice', 'currency', 'minRating']) {
    if (query[key]) params.set(key, query[key])
  }
  if (query.sort !== 'createdAt' || query.direction !== 'desc') {
    params.set('sort', query.sort)
    params.set('direction', query.direction)
  }
  if (query.page) params.set('page', String(query.page))
  return params
}

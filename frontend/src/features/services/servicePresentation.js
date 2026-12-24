import { BriefcaseBusiness, Car, Laptop, Scissors, Sparkles, Wrench, Zap } from 'lucide-react'

const categoryIcons = {
  'home-cleaning': Sparkles,
  'beauty-and-wellness': Scissors,
  'vehicle-maintenance': Car,
  'electrical-services': Zap,
  plumbing: Wrench,
  'professional-consultations': BriefcaseBusiness,
  'it-and-technical-support': Laptop,
}

export function formatPrice(price, currency) {
  if (price == null || !Number.isFinite(Number(price)) || !currency) return null
  try {
    return new Intl.NumberFormat('en-LK', {
      style: 'currency', currency, currencyDisplay: 'code', minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format(Number(price))
  } catch {
    return null
  }
}

export function formatDuration(minutes) {
  if (!Number.isInteger(minutes) || minutes <= 0) return null
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return [hours ? hours + ' hr' : '', remainder ? remainder + ' min' : ''].filter(Boolean).join(' ')
}

export function serviceCategoryIcon(slug) {
  return Object.hasOwn(categoryIcons, slug) ? categoryIcons[slug] : BriefcaseBusiness
}

export function serviceLocation(service) {
  return service.deliveryMode === 'ONLINE' ? 'Online' : service.serviceLocation
}

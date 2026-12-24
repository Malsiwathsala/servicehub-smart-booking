import { Sparkles, Scissors, Car, Zap, Wrench, BriefcaseBusiness, Laptop } from 'lucide-react'

// Static presentation of the category seed in V3__provider_and_services.sql.
// Live category availability and filtering will be connected in milestone 5.7.
export const serviceCategories = [
  {
    id: '33000000-0000-4000-8000-000000000001',
    name: 'Home Cleaning',
    description: 'Residential cleaning and household support.',
    icon: Sparkles,
  },
  {
    id: '33000000-0000-4000-8000-000000000002',
    name: 'Beauty and Wellness',
    description: 'Personal care, beauty and wellness services.',
    icon: Scissors,
  },
  {
    id: '33000000-0000-4000-8000-000000000003',
    name: 'Vehicle Maintenance',
    description: 'Vehicle servicing and maintenance.',
    icon: Car,
  },
  {
    id: '33000000-0000-4000-8000-000000000004',
    name: 'Electrical Services',
    description: 'Electrical installation and repair.',
    icon: Zap,
  },
  {
    id: '33000000-0000-4000-8000-000000000005',
    name: 'Plumbing',
    description: 'Plumbing installation and repair.',
    icon: Wrench,
  },
  {
    id: '33000000-0000-4000-8000-000000000006',
    name: 'Professional Consultations',
    description: 'Professional advice and consultations.',
    icon: BriefcaseBusiness,
  },
  {
    id: '33000000-0000-4000-8000-000000000007',
    name: 'IT and Technical Support',
    description: 'Technology assistance and technical support.',
    icon: Laptop,
  },
]

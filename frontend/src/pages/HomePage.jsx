import HeroSection from '@/features/landing/HeroSection'
import ServiceCategorySection from '@/features/landing/ServiceCategorySection'
import HowItWorksSection from '@/features/landing/HowItWorksSection'
import PlatformBenefitsSection from '@/features/landing/PlatformBenefitsSection'
import ProviderCTASection from '@/features/landing/ProviderCTASection'

export default function HomePage() {
  return (
    <div className="space-y-14 sm:space-y-20">
      <HeroSection />
      <ServiceCategorySection />
      <HowItWorksSection />
      <PlatformBenefitsSection />
      <ProviderCTASection />
    </div>
  )
}

import AboutSection from '../landing/AboutSection';
import ChatWidget from '../landing/ChatWidget';
import AudienceSection from '../landing/AudienceSection';
import DataSection from '../landing/DataSection';
import FaqSection from '../landing/FaqSection';
import FinalCta from '../landing/FinalCta';
import HeroSection from '../landing/HeroSection';
import HowSection from '../landing/HowSection';
import LandingFooter from '../landing/LandingFooter';
import PlatformSection from '../landing/PlatformSection';
import ScrollFloat from '../landing/ScrollFloat';
import WhySection from '../landing/WhySection';

export default function LandingView() {
  return (
    <>
      <ScrollFloat />
      <main id="top" className="overflow-x-clip">
        <HeroSection />
        <WhySection />
        <HowSection />
        <PlatformSection />
        <AudienceSection />
        <DataSection />
        <AboutSection />
        <FaqSection />
        <FinalCta />
      </main>
      <LandingFooter />
      <ChatWidget />
    </>
  );
}

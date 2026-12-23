import AboutSection from '../landing/AboutSection';
import ChatWidget from '../landing/ChatWidget';
import AudienceSection from '../landing/AudienceSection';
import FaqSection from '../landing/FaqSection';
import FinalCta from '../landing/FinalCta';
import HeroSection from '../landing/HeroSection';
import LandingFooter from '../landing/LandingFooter';
import PlatformSection from '../landing/PlatformSection';
import ScrollFloat from '../landing/ScrollFloat';

export default function LandingView() {
  return (
    <>
      <ScrollFloat />
      <main id="top" className="overflow-x-clip">
        <HeroSection />
        <PlatformSection />
        <AudienceSection />
        <AboutSection />
        <FaqSection />
        <FinalCta />
      </main>
      <LandingFooter />
      <ChatWidget />
    </>
  );
}

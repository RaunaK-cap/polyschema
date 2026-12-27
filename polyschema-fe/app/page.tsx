import "@/components/landing/landing.css";
import { Features } from "@/components/landing/features";
import { Footer } from "@/components/landing/footer";
import { Hero } from "@/components/landing/hero";

export default function Home() {
  return (
    <div className="paper">
      <main>
        <Hero />
        <Features />
      </main>
      <Footer />
    </div>
  );
}

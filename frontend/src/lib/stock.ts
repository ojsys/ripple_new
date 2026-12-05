// Placeholder photography (Unsplash License, see assets/stock/CREDITS.md). CMS uploads take precedence.
import heroFounders from '@/assets/stock/hero-founders.webp'
import founderLaptop from '@/assets/stock/founder-laptop.webp'
import accelerator from '@/assets/stock/accelerator-cohort.webp'
import lagos from '@/assets/stock/lagos-skyline.webp'
import agri from '@/assets/stock/agri-founder.webp'
import builder from '@/assets/stock/builder.webp'
import team from '@/assets/stock/team.webp'
import nightBridge from '@/assets/stock/night-bridge.webp'
import portrait1 from '@/assets/stock/portrait-1.webp'
import portrait2 from '@/assets/stock/portrait-2.webp'

export const stock = { heroFounders, founderLaptop, accelerator, lagos, agri, builder, team, nightBridge, portrait1, portrait2 }

const cardFallbacks = [founderLaptop, agri, builder, team, lagos, heroFounders]
/** Stable fallback image for a listing without an uploaded photo. */
export const fallbackFor = (id: number) => cardFallbacks[id % cardFallbacks.length]

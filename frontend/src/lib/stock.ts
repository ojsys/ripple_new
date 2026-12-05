// Placeholder photography (Unsplash License, see assets/stock/CREDITS.md). CMS uploads take precedence.
import heroFounders from '@/assets/stock/hero-founders.jpg'
import founderLaptop from '@/assets/stock/founder-laptop.jpg'
import accelerator from '@/assets/stock/accelerator-cohort.jpg'
import lagos from '@/assets/stock/lagos-skyline.jpg'
import agri from '@/assets/stock/agri-founder.jpg'
import builder from '@/assets/stock/builder.jpg'
import team from '@/assets/stock/team.jpg'
import nightBridge from '@/assets/stock/night-bridge.jpg'
import portrait1 from '@/assets/stock/portrait-1.jpg'
import portrait2 from '@/assets/stock/portrait-2.jpg'

export const stock = { heroFounders, founderLaptop, accelerator, lagos, agri, builder, team, nightBridge, portrait1, portrait2 }

const cardFallbacks = [founderLaptop, agri, builder, team, lagos, heroFounders]
/** Stable fallback image for a listing without an uploaded photo. */
export const fallbackFor = (id: number) => cardFallbacks[id % cardFallbacks.length]

import { motion, MotionConfig, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { AiChatIcon, ConvertIcon, MoviesIcon, MusicIcon, PhotosIcon, PrivacyIcon, ServerIcon, TvIcon } from '../../components/icons';
import { Link } from 'react-router-dom';
import TrendingBackground from '../../components/ui/TrendingBackground';
import { useRef, useState } from 'react';

// One element, not a <button> inside an <a>: that is invalid HTML and takes two Tab presses
const MotionLink = motion.create(Link);

const MARQUEE_ITEMS = ['MOVIES', 'TV SHOWS', 'MUSIC', 'PHOTOS', 'AI POWERED', 'SELF HOSTED', 'OPEN SOURCE', 'UNLIMITED'];

const PRIVACY_POLICY_URL = 'https://github.com/Chenul-Thenuwara/local-media-server/blob/HEAD/PRIVACY.md';

const features = [
  {
    num: '01',
    icon: ServerIcon,
    title: 'Self-Hosted',
    desc: 'Your media files stay on your own hardware, and Cineora never uploads copies of them. Your server, your rules.',
  },
  {
    num: '02',
    icon: PrivacyIcon,
    title: 'You Decide What Is Shared',
    desc: 'No ads, and no analytics in the desktop app. Reaching your server from outside your home is off until you turn it on.',
  },
  {
    num: '03',
    icon: ConvertIcon,
    title: 'Plays Almost Anything',
    desc: 'Files your browser can\'t play, such as HEVC video or DTS audio, are converted while you watch.',
  },
  {
    num: '04',
    icon: AiChatIcon,
    title: 'Built-in AI Chat',
    desc: 'Ask about movies, shows and music, or describe your mood and get suggestions for what to watch.',
  },
];

const mediaTypes = [
  { icon: MoviesIcon, label: 'Movies' },
  { icon: TvIcon, label: 'TV Shows' },
  { icon: MusicIcon, label: 'Music' },
  { icon: PhotosIcon, label: 'Photos' },
];

export default function Welcome() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: containerRef });
  const heroY = useTransform(scrollYProgress, [0, 0.3], [0, -80]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0]);

  // The bar gets a background once the page scrolls, or the text below shows through it
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, 'change', y => setScrolled(y > 24));

  return (
    // "user": no moving text or parallax for people who turned animations off
    <MotionConfig reducedMotion="user">
    <div ref={containerRef} className="relative bg-black text-white font-sans overflow-x-hidden selection:bg-blue-500/40">

      {/* Dynamic Background */}
      <TrendingBackground />

      {/* ─── NAV ─── */}
      <nav className={`fixed top-0 z-50 w-full border-b transition-colors duration-300 ${scrolled ? 'bg-black/80 backdrop-blur-xl border-white/10' : 'border-transparent'}`}>
        <div className="mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          {/* Logo */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="flex items-center gap-2.5"
          >
            <img src="/logo.svg" alt="" aria-hidden="true" className="w-8 h-8 md:w-9 md:h-9 shrink-0" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 font-bold text-lg md:text-xl tracking-widest uppercase">
              Cineora
            </span>
          </motion.div>

          {/* Nav Links */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="flex items-center gap-4 md:gap-8"
          >
            <Link to="/login" className="hidden sm:block whitespace-nowrap text-white/70 hover:text-white text-sm tracking-widest uppercase transition-colors duration-200">
              Sign In
            </Link>
              <MotionLink
                to="/signup"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="flex items-center gap-2 whitespace-nowrap bg-white text-black text-xs md:text-sm font-bold px-3 sm:px-4 md:px-5 py-2 md:py-2.5 rounded-full hover:bg-white/90 transition-all tracking-wider sm:tracking-widest uppercase"
              >
                Get Started
                <ArrowUpRight size={15} aria-hidden="true" />
              </MotionLink>
          </motion.div>
        </div>
      </nav>

      {/* ─── HERO ─── */}
      <motion.section
        style={{ y: heroY, opacity: heroOpacity }}
        className="relative z-10 min-h-screen min-h-svh pt-24 pb-16 flex flex-col items-center justify-center text-center px-6"
      >
        {/* Eye-brow label */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="inline-flex items-center gap-3 mb-6 md:mb-8"
        >
          <span className="hidden sm:block w-8 h-px bg-white/40" />
          <span className="text-white/70 text-[10px] sm:text-xs tracking-[0.2em] sm:tracking-[0.35em] uppercase font-medium">
            Your Personal Media Universe
          </span>
          <span className="hidden sm:block w-8 h-px bg-white/40" />
        </motion.div>

        {/* Main Headline */}
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          <h1 className="text-[clamp(2.75rem,12vw,10rem)] font-black leading-[0.95] tracking-[-0.04em]">
            <span className="block text-white">Your Media</span>
            <span className="block text-transparent bg-clip-text bg-gradient-to-br from-blue-400 via-purple-400 to-blue-600">
              Unleashed
            </span>
          </h1>
        </motion.div>

        {/* Sub headline */}
        <motion.p
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="mt-6 md:mt-8 text-white/75 text-base md:text-lg max-w-lg leading-relaxed text-balance"
        >
          Stream your whole collection of movies, shows, music and photos from your own server.
          No subscriptions. No ads.
        </motion.p>

        {/* Media type badges */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.6 }}
          className="flex items-center gap-2 md:gap-3 mt-8 flex-wrap justify-center px-2"
        >
          {mediaTypes.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-white/70 text-[10px] md:text-xs tracking-widest uppercase backdrop-blur-md"
            >
              <Icon size={14} />
              {label}
            </div>
          ))}
        </motion.div>

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.75 }}
          className="flex flex-col sm:flex-row items-center gap-4 mt-10 md:mt-12 w-full sm:w-auto px-4"
        >
            <MotionLink
              to="/signup"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className="group flex justify-center w-full sm:w-auto items-center gap-3 bg-white text-black font-bold px-8 py-4 rounded-full text-xs md:text-sm tracking-widest uppercase hover:bg-white/90 transition-all shadow-[0_0_60px_rgba(255,255,255,0.15)]"
            >
              Start Watching
              <ArrowUpRight size={16} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" aria-hidden="true" />
            </MotionLink>
            <MotionLink
              to="/login"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className="flex justify-center w-full sm:w-auto text-white/80 hover:text-white text-xs md:text-sm tracking-widest uppercase border border-white/25 px-8 py-4 rounded-full backdrop-blur-md hover:border-white/30 transition-all"
            >
              Sign In
            </MotionLink>
        </motion.div>

        {/* Scroll hint: only where there is room below the buttons */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5 }}
          aria-hidden="true"
          className="absolute bottom-6 left-1/2 -translate-x-1/2 hidden [@media(min-height:840px)]:flex flex-col items-center gap-2"
        >
          <span className="text-white/50 text-[10px] tracking-[0.3em] uppercase">Scroll</span>
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            className="w-px h-8 bg-gradient-to-b from-white/30 to-transparent"
          />
        </motion.div>
      </motion.section>

      {/* ─── MARQUEE ─── */}
      <div className="relative z-10 border-y border-white/10 bg-black/60 backdrop-blur-xl overflow-hidden py-5">
        <motion.div
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
          aria-hidden="true"
          // No gap here: -50% must land exactly on the second copy, or the loop jumps
          className="flex whitespace-nowrap w-max"
        >
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, i) => (
            <span key={i} className="text-[11px] tracking-[0.4em] uppercase text-white/50 font-semibold flex items-center gap-10 pr-10">
              {item}
              <span className="text-blue-500/50 text-xl">·</span>
            </span>
          ))}
        </motion.div>
      </div>

      {/* ─── FEATURES ─── */}
      <section className="relative z-10 bg-black py-20 md:py-32 px-4 md:px-8">
        <div className="max-w-6xl mx-auto">

          {/* Section header */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="mb-16 md:mb-24"
          >
            <p className="text-white/60 text-xs tracking-[0.35em] uppercase mb-4">Why Cineora</p>
            <h2 className="text-4xl md:text-7xl font-black tracking-[-0.03em] leading-tight text-white">
              Built for<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500">
                your own server.
              </span>
            </h2>
          </motion.div>

          {/* Feature list */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-white/5 rounded-2xl md:rounded-3xl overflow-hidden border border-white/5">
            {features.map((f, i) => (
              <motion.div
                key={f.num}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ delay: i * 0.1, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ backgroundColor: 'rgba(255,255,255,0.04)' }}
                className="group p-6 md:p-10 bg-black transition-colors duration-300 cursor-default"
              >
                <div className="flex items-start justify-between mb-6 md:mb-8">
                  <span className="text-white/40 text-xs tracking-[0.3em] font-bold" aria-hidden="true">{f.num}</span>
                  <f.icon size={44} brand />
                </div>
                <h3 className="text-xl md:text-2xl font-bold text-white mb-2 md:mb-3 tracking-tight">{f.title}</h3>
                <p className="text-white/70 text-sm md:text-base leading-relaxed">{f.desc}</p>
                <div className="mt-6 md:mt-8 w-8 h-px bg-white/10 group-hover:w-16 group-hover:bg-blue-500/50 transition-all duration-500" />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── STATS STRIP ─── */}
      <section className="relative z-10 bg-black border-t border-white/10 py-12 md:py-16 px-4 md:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
          {[
            { val: '4K', label: 'Quality Support' },
            { val: 'HEVC', label: 'Converted As You Watch' },
            { val: 'MIT', label: 'Open Source License' },
            { val: 'AI', label: 'Movie & Music Chat' },
          ].map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.6 }}
              className="text-center"
            >
              <p className="text-3xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-white to-white/40 tracking-tight mb-1 md:mb-2">{stat.val}</p>
              <p className="text-white/60 text-[10px] md:text-xs tracking-[0.15em] md:tracking-[0.25em] uppercase">{stat.label}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ─── FINAL CTA ─── */}
      <section className="relative z-10 bg-black py-24 md:py-40 px-4 md:px-8 text-center overflow-hidden">
        {/* Glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] md:w-[600px] h-[300px] bg-blue-600/10 blur-[120px] rounded-full pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="relative"
        >
          <p className="text-white/60 text-xs tracking-[0.35em] uppercase mb-4 md:mb-6">Ready to begin?</p>
          <h2 className="text-[clamp(2.75rem,11vw,8rem)] font-black tracking-[-0.04em] text-white leading-none mb-8 md:mb-10">
            Your screen.<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500">
              Your rules.
            </span>
          </h2>
          <div className="px-4">
            <MotionLink
              to="/signup"
              whileHover={{ scale: 1.04, boxShadow: '0 0 80px rgba(96,165,250,0.3)' }}
              whileTap={{ scale: 0.97 }}
              className="inline-flex justify-center items-center w-full sm:w-auto gap-3 whitespace-nowrap bg-white text-black font-bold px-6 md:px-10 py-4 md:py-5 rounded-full text-xs md:text-base tracking-wider sm:tracking-widest uppercase hover:bg-white/90 transition-all"
            >
              Create Your Server
              <ArrowUpRight size={18} aria-hidden="true" />
            </MotionLink>
          </div>
        </motion.div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="relative z-10 border-t border-white/5 bg-black py-6 md:py-8 px-4 md:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-white/60 text-xs tracking-[0.3em] uppercase font-bold">Cineora</span>
          <span className="text-white/50 text-xs tracking-wider text-center">Your Personal Media Universe</span>
          <span className="text-white/60 text-xs text-center">
            {__HOSTED__ && 'This website measures page views and loading times. '}
            <a href={PRIVACY_POLICY_URL} target="_blank" rel="noreferrer" className="underline hover:text-white transition-colors">Privacy policy</a>
          </span>
        </div>
      </footer>

    </div>
    </MotionConfig>
  );
}

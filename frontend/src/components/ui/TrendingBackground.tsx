// ... imports ...
import { useEffect, useState } from 'react';
import { motion, useReducedMotion, useSpring } from 'framer-motion';
import api from '../../lib/api';

interface Movie {
  id: number;
  poster_path: string;
}

export default function TrendingBackground() {
  const [movies, setMovies] = useState<Movie[]>([]);
  // Motion values, not state: state re-rendered all 200 posters on every mouse move
  const spring = { stiffness: 150, damping: 15, mass: 0.1 };
  const x = useSpring(0, spring);
  const y = useSpring(0, spring);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    api.get('/tmdb/trending')
      .then(res => {
        const data = res.data;
        // Titles without a poster would show as broken images
        const results: Movie[] = (data.results || []).filter((m: Movie) => m.poster_path);
        // Generate pool by repeatedly adding shuffled sets of the source items
        // This guarantees local uniqueness (no duplicates within each chunk)
        const finalPool: Movie[] = [];

        for (let i = 0; i < 10; i++) {
          // Shuffle a fresh copy of the results
          const chunk = [...results];
          for (let j = chunk.length - 1; j > 0; j--) {
            const k = Math.floor(Math.random() * (j + 1));
            [chunk[j], chunk[k]] = [chunk[k], chunk[j]];
          }
          finalPool.push(...chunk);
        }

        // Just a final safety check for chunk boundaries
        // If the end of one chunk matches the start of the next, swap the first item
        for (let i = 1; i < finalPool.length; i++) {
          if (finalPool[i].id === finalPool[i - 1].id) {
            // simple swap with neighbor
            const next = (i + 1) % finalPool.length;
            [finalPool[i], finalPool[next]] = [finalPool[next], finalPool[i]];
          }
        }

        setMovies(finalPool);
      })
      .catch(err => console.error('Failed to fetch movies', err));
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const handleMouseMove = (e: MouseEvent) => {
      // Up to 20px, away from the pointer
      x.set(((e.clientX / window.innerWidth) * 2 - 1) * -20);
      y.set(((e.clientY / window.innerHeight) * 2 - 1) * -20);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [x, y, reducedMotion]);

  if (movies.length === 0) return <div className="fixed inset-0 bg-black" />;

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-black">
      <div className="absolute inset-0 opacity-50">
        <motion.div
          // rotate/scale here too: x and y write `transform`, which replaces Tailwind's -rotate-12 scale-150
          // Turns around the middle of the screen: the wall is far taller than that, and turning
          // around its own middle swings one side out of view on phones
          style={{ x, y, rotate: -12, scale: 1.6, originX: 0.5, originY: '50vh' }}
          className="grid grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2 content-start"
        >
          {movies.map((movie, index) => (
            <motion.div
              key={`${movie.id}-${index}`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: Math.min(index * 0.02, 1.2) }}
              whileHover={{
                scale: 1.5,
                zIndex: 50,
                opacity: 1,
                transition: { type: "spring", stiffness: 300, damping: 10 }
              }}
              className="aspect-[2/3] rounded-xl overflow-hidden shadow-2xl bg-white/5 cursor-default relative"
            >
              <img
                src={`https://image.tmdb.org/t/p/w342${movie.poster_path}`}
                alt=""
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/0 hover:bg-black/20 transition-colors" />
            </motion.div>
          ))}
        </motion.div>
        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-transparent to-black pointer-events-none" />
      </div>
    </div>
  );
}

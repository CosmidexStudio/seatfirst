'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { movies, stillSrc } from '../data/movies';
import { paths } from '../paths';

/** The films as a wall of titles; the one you point at fills the window. On a touch screen it is the one nearest the middle. */
export function FilmWall() {
  const [current, setCurrent] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!window.matchMedia('(hover: none)').matches) return;
    const update = () => {
      const middle = window.innerHeight * 0.5;
      const gaps = [...list.current!.children].map((el) => {
        const r = el.getBoundingClientRect();
        return Math.abs(r.top + r.height / 2 - middle);
      });
      setCurrent(gaps.indexOf(Math.min(...gaps)));
    };
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <div className="relative isolate overflow-hidden">
      {movies.map((movie, i) => (
        <img
          key={movie.id}
          src={stillSrc(movie)}
          alt=""
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 -z-10 size-full object-cover transition-[opacity,scale] duration-700 ease-out-soft motion-reduce:transition-none ${i === current ? 'scale-100 opacity-100' : 'scale-[1.08] opacity-0'}`}
        />
      ))}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgb(7_5_5/0.86),rgb(7_5_5/0.55)_45%,rgb(7_5_5/0.1)_80%),linear-gradient(to_top,var(--color-auditorium),transparent_30%,transparent_75%,var(--color-auditorium))]" aria-hidden="true" />

      <div className="mx-auto w-full max-w-[96rem] px-5 py-28 sm:px-10 md:py-40">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <p className="max-w-xl text-lg leading-snug font-medium text-screen sm:text-[1.375rem]" id="demo-about">
            Our demo cinema is made up, but it works. Pick a film, sit in a seat, check out and get a ticket. Nothing is charged.
          </p>
          <Link href={paths.demo()} className="btn btn-primary btn-lg">
            Book at the demo cinema
          </Link>
        </div>
        <ul ref={list} className="mt-12 md:mt-16" aria-label="Films showing at the demo cinema">
          {movies.map((movie, i) => (
            <li key={movie.id}>
              <Link
                href={paths.movie(movie.id)}
                onPointerEnter={() => setCurrent(i)}
                onFocus={() => setCurrent(i)}
                className={`block w-fit rounded font-display text-[min(10.4vw,14vh,8.5rem)] leading-[0.88] max-md:py-1 font-extrabold tracking-[-0.01em] transition-[color,translate] duration-300 ease-out-soft ${i === current ? 'text-screen md:translate-x-4' : 'text-screen/50'}`}
              >
                {movie.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The embed, as it would look in an editor. */
export function CodeSample() {
  const tag = 'text-projector';
  const attr = 'text-gold-light';
  const str = 'text-[#9fe0b4]';
  return (
    <pre className="overflow-x-auto rounded-xl bg-upholstery p-6 text-[0.875rem] leading-[1.75] text-screen sm:p-8">
        <code>
          <span className="text-usher">{'// Your seat page'}</span>
          {'\n'}
          <span className={tag}>{'<SeatPicker'}</span>
          {'\n  '}
          <span className={attr}>hall</span>={'{hall}'}
          {'\n  '}
          <span className={attr}>screenTitle</span>=<span className={str}>"Lanternfall"</span>
          {'\n  '}
          <span className={attr}>trailerSrc</span>={'{film.trailer}'}
          {'\n  '}
          <span className={attr}>currency</span>=<span className={str}>"EUR"</span>
          {'\n  '}
          <span className={attr}>accentColor</span>=<span className={str}>"#f6c453"</span>
          {'\n  '}
          <span className={attr}>onConfirm</span>={'{(seats) => checkout(seats)}'}
          {'\n'}
          <span className={tag}>{'/>'}</span>
        </code>
      </pre>
  );
}

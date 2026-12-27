const WORDS = ["Bad", "Poor", "Fine", "Good", "Very good"];
export const Star = ({ size = 32, className = "" }: { size?: number; className?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className={className}><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" /></svg>
);

/** Five radio buttons. Picking one also fills the stars before it. */
export function StarPicker({ value }: { value: number | null }) {
  return (
    <fieldset><legend className="sr-only">How was it?</legend>
      <div className="flex justify-between gap-1 sm:justify-start">{WORDS.map((word, i) => (
        <label key={word} className="grid size-13 cursor-pointer place-items-center rounded-full transition-[scale] duration-300 ease-spring active:scale-90 has-checked:[&_svg]:fill-current has-focus-visible:outline-3 [&:has(~label_:checked)_svg]:fill-current">
          <input type="radio" name="stars" value={i + 1} defaultChecked={value === i + 1} className="sr-only" /><Star className="fill-transparent" /><span className="sr-only">{word}</span>
        </label>
      ))}</div>
    </fieldset>
  );
}

export default function Loader() {
  return (
    <div className="relative z-10 grid h-full place-items-center">
      <div className="flex flex-col items-center gap-5">
        <div className="relative h-14 w-14">
          <div className="absolute inset-0 animate-spin rounded-full border border-violet/20 border-t-cyan" />
          <div className="absolute inset-2 animate-spin rounded-full border border-cyan/10 border-b-violet [animation-direction:reverse] [animation-duration:1.6s]" />
        </div>
        <span className="text-xs tracking-[0.5em] text-mute">OMNIA</span>
      </div>
    </div>
  )
}

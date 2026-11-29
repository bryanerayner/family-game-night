import { animate } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

export function AnimatedNumber({ value, duration = 0.9 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const c = animate(from.current, value, { duration, ease: 'easeOut', onUpdate: (v) => { from.current = v; setShown(Math.round(v)) } })
    return () => c.stop()
  }, [value, duration])
  return <>{shown}</>
}

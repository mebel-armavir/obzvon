import { motion } from 'framer-motion'

/** Плавное появление при прокрутке. */
export default function Reveal({ children, delay = 0, y = 40, x = 0, className = '', as = 'div', ...rest }) {
  const M = motion[as]
  return (
    <M
      initial={{ opacity: 0, y, x }}
      whileInView={{ opacity: 1, y: 0, x: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.9, delay, ease: [0.2, 0.7, 0.2, 1] }}
      className={className}
      {...rest}
    >
      {children}
    </M>
  )
}

import React from 'react'
import styles from './styles.module.css'

type Props = {
  title: string
  children: React.ReactNode
  links: { href: string; label: string }[]
}

export default function ProductBridgeCard({ title, children, links }: Props): JSX.Element {
  return (
    <aside className={styles.card} aria-label={title} data-product-bridge>
      <h3 className={styles.title}>{title}</h3>
      <div className={styles.description}>{children}</div>
      <ul className={styles.actions}>
        {links.map(({ href, label }) => <li key={href}><a href={href}>{label}</a></li>)}
      </ul>
    </aside>
  )
}

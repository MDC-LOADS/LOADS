import { render, screen } from '@testing-library/react'
import Overview from '../pages/Overview'

describe('Overview page', () => {
  it('renders KPI titles', () => {
    render(<Overview />)
    expect(screen.getByText('概览')).toBeInTheDocument()
    expect(screen.getByText('写入 TPS')).toBeInTheDocument()
  })
})


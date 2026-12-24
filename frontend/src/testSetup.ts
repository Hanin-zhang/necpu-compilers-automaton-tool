import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// jsdom does not currently implement modal focus or the native dialog methods.
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () { this.open = false }

// Run the same ELK algorithms in process because jsdom has no Worker implementation.
vi.mock('elkjs/lib/elk-api', async () => {
  const { default: ELK } = await import('elkjs')
  return { default: class extends ELK { constructor() { super() } } }
})

import { useSyncExternalStore } from 'react'
import { motionPolicy } from '../lib/motion-preference'

const read = () => motionPolicy.matches
const preference = () => motionPolicy.preference

function subscribe(refresh: () => void) {
  motionPolicy.addEventListener('change', refresh)
  return () => motionPolicy.removeEventListener('change', refresh)
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, read, read)
}

function subscribePreference(refresh: () => void) {
  motionPolicy.addEventListener('preference', refresh)
  return () => motionPolicy.removeEventListener('preference', refresh)
}

export function useMotionPreference() {
  return useSyncExternalStore(subscribePreference, preference, preference)
}

'use client';

import { useEffect } from 'react';
import { startHomeMotion } from './motion';

type Props = { pin1: string; pin2: string; pin3: string; pauseLabel: string; playLabel: string };

/** Runs the prototype's home-page animation engine against the server-rendered markup. */
export default function HomeMotion({ pin1, pin2, pin3, pauseLabel, playLabel }: Props) {
  useEffect(
    () => startHomeMotion({ pins: [pin1, pin2, pin3], pauseLabel, playLabel }),
    [pin1, pin2, pin3, pauseLabel, playLabel],
  );
  return null;
}

import type { ClockPort } from '../../domain/port/clock.port.ts';

export class SystemClockAdapter implements ClockPort {
  now(): Date {
    return new Date();
  }
}

import { api } from './api';
import type { HealthStatus } from '../types/api.types';

export function fetchHealthStatus(): Promise<HealthStatus> {
  return api.getHealth();
}

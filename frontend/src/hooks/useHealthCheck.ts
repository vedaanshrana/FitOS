import { useEffect, useState } from 'react';
import { fetchHealthStatus } from '../services/healthService';
import type { HealthStatus } from '../types/api.types';

interface HealthCheckState {
  data: HealthStatus | null;
  loading: boolean;
  error: string | null;
}

export function useHealthCheck(): HealthCheckState {
  const [state, setState] = useState<HealthCheckState>({
    data: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;

    fetchHealthStatus()
      .then((data) => {
        if (!active) return;
        setState({ data, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to reach API',
        });
      });

    return () => {
      active = false;
    };
  }, []);

  return state;
}

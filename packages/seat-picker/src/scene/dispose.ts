import { useLayoutEffect } from 'react';

/** Dispose GPU resources created in useMemo when they are replaced or unmounted. */
export function useDisposeOnChange(...resources: ({ dispose(): void } | null | undefined)[]) {
  useLayoutEffect(() => () => resources.forEach((r) => r?.dispose()), resources); // eslint-disable-line react-hooks/exhaustive-deps
}

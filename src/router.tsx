import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // staleTime 0: cached data shows instantly on revisit, but is always refetched in the
  // background, so users never keep seeing outdated balances or stock.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 0, gcTime: 15 * 60_000, refetchOnWindowFocus: true, retry: 1 },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadDelay: 50,
    defaultPreloadStaleTime: 0,
  });

  return router;
};

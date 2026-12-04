// A small router over the History API: the app has five screens, so it needs no library.
import { createContext, useCallback, useContext, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { matchRoute, type Route } from "./lib/routes.ts";

type Nav = { route: Route; navigate: (to: string) => void };
const NavContext = createContext<Nav | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    if (url.origin !== window.location.origin) {
      window.location.assign(url.href);
      return;
    }
    if (url.pathname !== window.location.pathname) {
      window.history.pushState(null, "", url.pathname + url.search + url.hash);
      setPath(url.pathname);
      if (!url.hash) window.scrollTo(0, 0);
    }
    if (url.hash) {
      const id = url.hash.slice(1);
      // After React has drawn the page the link points into.
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView(), 0);
    }
  }, []);
  return <NavContext.Provider value={{ route: matchRoute(path), navigate }}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useNav must be used inside RouterProvider");
  return nav;
}

/** A link to one of the app's own pages, followed without a page load. */
export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { navigate } = useNav();
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(href);
  };
  return <a href={href} onClick={follow} {...rest} />;
}

// Web page shell (static rendering). Only runs at build time, in Node: no browser APIs here.
// Same as Expo's default shell (scripts, fonts and <Head> tags come from useServerDocumentContext),
// with French as the language and a viewport that stops the zoom on fields.
import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html lang="fr" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        {/* Single address: the old address (refripe.expo.app), www and the Cloudflare one send to
            https://refripe.ci, same page (path, query and hash kept, so payment returns still work). */}
        <script dangerouslySetInnerHTML={{ __html: "(function(){var h=location.hostname;if(h==='refripe.expo.app'||h==='www.refripe.ci'||h==='refripe.pages.dev'){location.replace('https://refripe.ci'+location.pathname+location.search+location.hash)}})()" }} />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        {/* maximum-scale=1: iPhones no longer zoom in when a field (search bar…) gets the focus,
            which broke the layout. Pinch-to-zoom still works on iOS. */}
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
        <ScrollViewStyleReset />
        {/* Thin, even rendering (Mac/dark mode draws light-on-dark text heavier without it). */}
        <style dangerouslySetInnerHTML={{ __html: 'html,body{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility}' }} />
        {headNodes}
        {/* « Re » icon; ThemeProvider swaps it between the light and dark versions with the site's mode. */}
        <link rel="icon" type="image/png" sizes="192x192" href="/favicon-dark.png" />
        <link rel="icon" type="image/png" sizes="48x48" href="/favicon-dark-48.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon-dark.png" />
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

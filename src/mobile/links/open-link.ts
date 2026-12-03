/**
 * How DappGo apps open links. The app passes its native openers (expo-web-browser's
 * openBrowserAsync and React Native's Linking.openURL), so this module has no native imports.
 */
export interface LinkOpeners {
  /** In-app browser (SFSafariViewController / Custom Tabs). */
  openBrowserAsync(url: string, options: { createTask: false }): Promise<unknown>;
  /** Hand the URL to the OS (store pages, mailto:, other schemes). */
  openURL(url: string): Promise<unknown>;
}

// Store pages and non-web schemes belong to the OS; every other web page stays in the app.
const OS_HOSTS = /^(?:apps\.apple\.com|itunes\.apple\.com|play\.google\.com)$/i;
const WEB_URL = /^https?:\/\/([^/?#:\s]+)(?::\d+)?(?:[/?#][^\s]*)?$/i;
const ARTICLE_URL = /^https?:\/\/[^/?#\s]+(?:[/?#][^\s]*)?$/i;

/** True when the URL is opened in the in-app browser rather than handed to the OS. */
export function opensInApp(url: string): boolean {
  const match = WEB_URL.exec(url.trim());
  return !!match && !OS_HOSTS.test(match[1]);
}

export interface LinkOpener {
  /**
   * Open a link the way users expect inside DappGo apps: web pages in the in-app
   * browser (in this task), store pages, mailto: and other schemes through the OS.
   * Repeated taps share one open.
   */
  openLink(url: string): Promise<void>;
  /**
   * Open publisher news above the current screen, keeping navigation in the app.
   * Throws `unsupported_news_url` for anything that is not an http(s) article URL.
   */
  openNewsArticle(url: string): Promise<void>;
}

/** One opener per app; links and news articles keep separate "one open at a time" guards, as before. */
export function createLinkOpener(openers: LinkOpeners): LinkOpener {
  let openingLink: Promise<void> | null = null;
  let openingArticle: Promise<void> | null = null;

  async function openLink(url: string): Promise<void> {
    const target = url.trim();
    if (!opensInApp(target)) {
      await openers.openURL(target);
      return;
    }
    if (openingLink) return openingLink;
    const request = openers.openBrowserAsync(target, { createTask: false }).then(() => {});
    openingLink = request;
    try {
      await request;
    } finally {
      if (openingLink === request) openingLink = null;
    }
  }

  async function openNewsArticle(url: string): Promise<void> {
    const article = url.trim();
    // Preserve the publisher's path exactly. React Native's partial URL class
    // can append a slash to article paths, which breaks some source websites.
    if (!ARTICLE_URL.test(article)) {
      throw new Error('unsupported_news_url');
    }
    if (openingArticle) return openingArticle;
    // Keep Android Custom Tabs in this app's task so Back returns directly to the originating screen.
    const request = openers.openBrowserAsync(article, { createTask: false }).then(() => {});
    openingArticle = request;
    try {
      await request;
    } finally {
      if (openingArticle === request) openingArticle = null;
    }
  }

  return { openLink, openNewsArticle };
}

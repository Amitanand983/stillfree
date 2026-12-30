// Browsers that aren't a person, told by what they say about themselves. Real browsers all start "Mozilla/";
// scripts (curl, Python, Node) don't. Crawlers and headless Chrome name themselves. A bot that pretends
// to be an ordinary browser gets through. ("cubot" is a phone maker, not a bot.)
const NAMED = /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|phantomjs|facebookexternalhit|meta-external|google-inspectiontool|apis-google|mediapartners/i;
export const automated = (userAgent: string) => !userAgent.startsWith('Mozilla/') || NAMED.test(userAgent);

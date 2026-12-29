const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** happy-dom's parser with the CDATA sections it does not know turned into plain text, as a browser reads them. */
export class CdataDomParser extends DOMParser {
  override parseFromString(text: string, type: DOMParserSupportedType): Document {
    const plain = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, content: string) =>
      escaped(content),
    );
    return super.parseFromString(type === 'text/xml' ? plain : text, type);
  }
}

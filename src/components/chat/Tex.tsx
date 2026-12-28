import { useMemo } from 'react';
import katex from 'katex';

/** Maths written by us, not by users. */
export const Tex = ({ children }: { children: string }) => {
  const html = useMemo(() => katex.renderToString(children, { throwOnError: false }), [children]);
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
};

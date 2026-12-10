import React from 'react';
import Head from '@docusaurus/Head';
import { useDoc } from '@docusaurus/plugin-content-docs/client';
import ContentActions from '@site/src/components/ContentActions';
import { resolveRawDocUrl } from '@site/src/components/CopyPageMenu/utils';

export default function DocsActions(): JSX.Element {
  const { metadata } = useDoc();
  const editUrl = metadata.editUrl;
  const rawUrl = resolveRawDocUrl(editUrl);

  // Intentionally use blob (view) URL instead of edit URL.
  // This lets users see the file first and choose their preferred editing method:
  // Web IDE, single file editor, clone and edit locally, etc.
  const viewUrl = editUrl ? editUrl.replace('/-/edit/', '/-/blob/') : null;

  return (
    <>
      {rawUrl && (
        <Head>
          <link rel="alternate" type="text/markdown" href={rawUrl} />
        </Head>
      )}
      <ContentActions
        rawUrl={rawUrl}
        pagePath={metadata.permalink}
        editUrl={viewUrl}
        align="right"
      />
    </>
  );
}

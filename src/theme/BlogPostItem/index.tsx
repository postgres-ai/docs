import React from 'react';
import Head from '@docusaurus/Head';
import BlogReadingNavigation from '@site/src/components/BlogReadingNavigation';
import CopyPageMenu from '@site/src/components/CopyPageMenu';
import { resolveRawBlogUrl } from '@site/src/components/CopyPageMenu/utils';
import {useBlogPost} from '@docusaurus/plugin-content-blog/client';
import BlogPostItem from '@theme-original/BlogPostItem';
import BlogPostItemHeaderTitle from '@theme/BlogPostItem/Header/Title';
import BlogPostItemHeaderInfo from '@theme/BlogPostItem/Header/Info';
import BlogPostItemHeaderAuthors from '@theme/BlogPostItem/Header/Authors';
import BlogPostItemContent from '@theme/BlogPostItem/Content';
import BlogPostItemFooter from '@theme/BlogPostItem/Footer';
import type {Props} from '@theme/BlogPostItem';

export default function BlogPostItemWrapper(props: Props): JSX.Element {
  const {metadata, assets, isBlogPostPage} = useBlogPost();
  const {frontMatter} = metadata;
  // `hide_cover_image: true` keeps `image` for social cards only.
  const coverImage = frontMatter.hide_cover_image
    ? undefined
    : assets.image ?? frontMatter.image;

  if (!isBlogPostPage) {
    // For blog listing pages, use the original component (no cover images or copy menu)
    return <BlogPostItem {...props} />;
  }

  const rawUrl = resolveRawBlogUrl(metadata.editUrl);

  // For individual blog post pages, place CopyPageMenu in the header meta column
  // right beneath date + reading time, and render the cover image after the header.
  return (
    <article itemProp="blogPost" itemScope itemType="http://schema.org/BlogPosting">
      {rawUrl && (
        <Head>
          <link rel="alternate" type="text/markdown" href={rawUrl} />
        </Head>
      )}
      <header>
        <BlogPostItemHeaderTitle />
        <BlogPostItemHeaderInfo />
        <BlogPostItemHeaderAuthors />
        <div className="pgai-blog-post-actions" data-copy-page-ignore="true">
          <CopyPageMenu rawUrl={rawUrl} pagePath={metadata.permalink} align="right" />
        </div>
      </header>
      <BlogReadingNavigation mobile />

      {/* Display cover image after title and author */}
      {coverImage && (
        <div style={{
          marginBottom: '2rem',
          textAlign: 'center' as const,
        }}>
          <img
            src={coverImage}
            alt={metadata.title}
            style={{
              maxWidth: '100%',
              height: 'auto',
              borderRadius: '8px',
              boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
            }}
            loading="eager"
          />
        </div>
      )}

      <BlogPostItemContent>{props.children}</BlogPostItemContent>
      <BlogPostItemFooter />
    </article>
  );
}

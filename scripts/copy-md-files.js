const fs = require('fs');
const path = require('path');

function copyMarkdownFiles(sourceDir, targetDir) {
  // Create target directory if it doesn't exist
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  function copyRecursive(src, dest) {
    const items = fs.readdirSync(src);
    
    items.forEach(item => {
      const srcPath = path.join(src, item);
      const destPath = path.join(dest, item);
      const stat = fs.statSync(srcPath);
      
      if (stat.isDirectory()) {
        // Create directory and copy its contents
        if (!fs.existsSync(destPath)) {
          fs.mkdirSync(destPath, { recursive: true });
        }
        copyRecursive(srcPath, destPath);
      } else if (item.endsWith('.md') || item.endsWith('.mdx')) {
        // Normalize .mdx to .md so raw markdown URLs stay consistent.
        const outPath = destPath.replace(/\.mdx$/, '.md');
        fs.copyFileSync(srcPath, outPath);
        console.log(`Copied: ${srcPath} -> ${outPath}`);
      }
    });
  }

  copyRecursive(sourceDir, targetDir);
}

// Copy docs and blog posts to static/raw/{docs,blog}
const docsDir = path.resolve(__dirname, '../docs');
const rawDocsDir = path.resolve(__dirname, '../static/raw/docs');
const blogDir = path.resolve(__dirname, '../blog');
const rawBlogDir = path.resolve(__dirname, '../static/raw/blog');

console.log('Copying markdown files...');
copyMarkdownFiles(docsDir, rawDocsDir);
copyMarkdownFiles(blogDir, rawBlogDir);
console.log('Done!');
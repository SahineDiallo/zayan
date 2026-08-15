import Image from 'next/image';
import Link from 'next/link';
import { blogPosts } from '@/src/data/homeContent';

const LatestNews = () => {
  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Our Latest News</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {blogPosts.map((post) => (
            <article key={post.id}>
              <Link href="/blog" className="block relative aspect-[4/3] rounded-md overflow-hidden mb-3 group">
                <Image src={post.image} alt={post.title} fill sizes="(max-width: 768px) 50vw, 25vw" className="object-cover group-hover:scale-105 transition-transform duration-500" />
              </Link>
              <p className="text-xs text-body mb-1.5">{post.date} • by {post.author}</p>
              <h3 className="text-sm font-semibold text-foreground mb-2 line-clamp-2">{post.title}</h3>
              <Link href="/blog" className="text-xs font-semibold text-primary underline">Read More</Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default LatestNews;

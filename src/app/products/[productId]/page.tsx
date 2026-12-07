import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { collection, getCountFromServer, query, where } from 'firebase/firestore';
import ProductDetailClient from '../_components/ProductDetailClient';
import { getProductEditorialStory } from '../_components/productEditorialStories';
import { db } from '@/shared/libs/firebase/firebase';
import { ProductService } from '@/shared/services/productService';
import type { Product } from '@/shared/types/product';
import { buildDemoProductReviews } from '@/shared/utils/demoProductReviews';
import { serializeProduct } from '@/shared/utils/serialize';
import { ReviewProvider } from '@/context/reviewProvider';
import {
  buildProductJsonLd,
  canonicalUrl,
  getOpenGraphImage,
  serializeJsonLd,
} from '@/shared/constants/seo';

interface ProductPageProps {
  params: Promise<{
    productId: string;
  }>;
}

const getProductDetail = cache(async (productId: string) => {
  const product = await ProductService.getPublicProductById(productId);
  if (!product) {
    return null;
  }

  const editorialStory = getProductEditorialStory(product.id);
  if (!editorialStory) {
    return { product, editorialStory };
  }

  const galleryImage = editorialStory.galleryImage;
  const detailImages = product.detailImages?.filter((image) => (
    image !== product.mainImage && !product.images.includes(image)
  ));

  return {
    product: {
      ...product,
      detailImages,
      ...(galleryImage && { mainImage: galleryImage, images: [galleryImage] }),
    },
    editorialStory,
  };
});

async function getDevelopmentDemoReviews(product: Product) {
  if (process.env.NODE_ENV !== 'development' || product.reviewCount !== 0) {
    return undefined;
  }

  try {
    const productReviews = query(collection(db, 'reviews'), where('productId', '==', product.id));
    const countSnapshot = await getCountFromServer(productReviews);
    return countSnapshot.data().count === 0 ? buildDemoProductReviews(product) : undefined;
  } catch {
    return undefined;
  }
}

function getMissingProductMetadata(): Metadata {
  return {
    title: '상품을 찾을 수 없습니다 - STYNA',
    description: 'STYNA에서 현재 판매 중인 상품을 확인해 주세요.',
    robots: { index: false, follow: false },
  };
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { productId } = await params;
  const detail = await getProductDetail(productId);
  if (!detail) {
    return getMissingProductMetadata();
  }

  const { product } = detail;
  const productImage = product.mainImage || product.images[0] || '/thum.png';
  const formattedPrice = new Intl.NumberFormat('ko-KR').format(product.price);
  const description = `${product.description} | 가격: ${formattedPrice}원 | STYNA`;
  const canonical = canonicalUrl(`/products/${encodeURIComponent(productId)}`);
  const openGraphImage = getOpenGraphImage(
    productImage,
    `${product.name} - ${product.brand}`,
  );

  return {
    title: `${product.name} - ${product.brand} | STYNA`,
    description,
    keywords: [product.name, product.brand, product.category, '쇼핑몰', 'STYNA', ...(product.tags || [])],
    alternates: { canonical },
    openGraph: {
      title: `${product.name} - ${product.brand}`,
      description,
      images: [openGraphImage],
      type: 'website',
      siteName: 'STYNA',
      url: canonical,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${product.name} - ${product.brand}`,
      description,
      images: [openGraphImage.url],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { productId } = await params;
  const detail = await getProductDetail(productId);
  if (!detail) {
    notFound();
  }

  const { product, editorialStory } = detail;
  const serializedProduct = serializeProduct(product);
  const productJsonLd = serializeJsonLd(buildProductJsonLd(product));
  const demoReviews = await getDevelopmentDemoReviews(product);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: productJsonLd }}
      />
      <ReviewProvider>
        <ProductDetailClient
          product={serializedProduct}
          editorialStory={editorialStory}
          {...(demoReviews && { demoReviews })}
        />
      </ReviewProvider>
    </>
  );
}

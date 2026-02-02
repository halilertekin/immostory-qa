'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { listingsApi, videosApi } from '@/lib/api';
import type { Listing, Video } from '@/lib/types';
import Link from 'next/link';

export default function ListingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [listing, setListing] = useState<Listing | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [videoCreating, setVideoCreating] = useState(false);

  useEffect(() => {
    const fetchListing = async () => {
      try {
        const listingResponse = await listingsApi.getById(id);
        setListing(listingResponse);
        setLoading(false);
      } catch (err) {
        setError('Ilan bulunamadi');
        setLoading(false);
      }
    };

    const fetchVideos = async () => {
      try {
        const videosResponse = await videosApi.getAll({ limit: 20 });
        // Filter videos for this listing
        const listingVideos = (videosResponse.data || []).filter(
          (v: Video) => v.listingId === id
        );
        setVideos(listingVideos);
      } catch (err) {
        console.error('Videos yuklenemedi:', err);
      }
    };

    if (id) {
      fetchListing();
      fetchVideos();
    }
  }, [id]);

  const createVideo = async () => {
    if (!listing) return;

    setVideoCreating(true);
    try {
      await videosApi.create({
        listingId: listing.id,
        language: 'nl',
        style: 'modern',
      });
      // Refresh videos
      const videosResponse = await videosApi.getAll({ limit: 20 });
      const listingVideos = (videosResponse.data || []).filter(
        (v: Video) => v.listingId === id
      );
      setVideos(listingVideos);
    } catch (err) {
      setError('Video olusturulamadi');
    } finally {
      setVideoCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-white">Yukleniyor...</div>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-red-500">{error || 'Ilan bulunamadi'}</div>
      </div>
    );
  }

  const mainImage = listing.images?.find(img => img.isMain) || listing.images?.[0];

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="max-w-6xl mx-auto">
        {/* Back button */}
        <Link
          href="/listings"
          className="inline-flex items-center text-gray-400 hover:text-white mb-6"
        >
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Ilanlara Don
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left column - Images and details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Main image */}
            <div className="glass-card overflow-hidden">
              {mainImage ? (
                <img
                  src={mainImage.url}
                  alt={mainImage.alt || listing.title}
                  className="w-full h-96 object-cover"
                />
              ) : (
                <div className="w-full h-96 bg-gray-800 flex items-center justify-center text-gray-600">
                  Gorsel Yok
                </div>
              )}
            </div>

            {/* Image gallery */}
            {listing.images && listing.images.length > 1 && (
              <div className="grid grid-cols-4 gap-4">
                {listing.images.map((image, idx) => (
                  <div
                    key={idx}
                    className={`glass-card overflow-hidden cursor-pointer ${
                      image.url === mainImage?.url ? 'ring-2 ring-purple-500' : ''
                    }`}
                  >
                    <img
                      src={image.url}
                      alt={image.alt || `Image ${idx + 1}`}
                      className="w-full h-24 object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Listing details */}
            <div className="glass-card p-6">
              <h1 className="text-3xl font-bold text-white mb-2">{listing.title}</h1>

              {listing.price && (
                <p className="text-3xl font-bold text-blue-400 mb-4">
                  {typeof listing.price === 'number'
                    ? listing.price.toLocaleString('tr-TR')
                    : listing.price}{' '}
                  EUR
                </p>
              )}

              {listing.description && (
                <p className="text-gray-300 mb-6">{listing.description}</p>
              )}

              {/* Property details */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                {listing.bedrooms !== undefined && listing.bedrooms > 0 && (
                  <div className="flex items-center text-gray-300">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                    </svg>
                    {listing.bedrooms} Yatak Odasi
                  </div>
                )}

                {listing.bathrooms !== undefined && listing.bathrooms > 0 && (
                  <div className="flex items-center text-gray-300">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" />
                    </svg>
                    {listing.bathrooms} Banyo
                  </div>
                )}

                {listing.livingArea && (
                  <div className="flex items-center text-gray-300">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                    </svg>
                    {listing.livingArea} m²
                  </div>
                )}

                {listing.propertyType && (
                  <div className="flex items-center text-gray-300">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    {listing.propertyType}
                  </div>
                )}
              </div>

              {/* Address */}
              {(listing.address || listing.city || listing.postalCode) && (
                <div className="border-t border-gray-700 pt-4 mb-4">
                  <h3 className="text-lg font-semibold text-white mb-2">Adres</h3>
                  <p className="text-gray-300">
                    {[listing.address, listing.postalCode, listing.city]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {listing.province && (
                    <p className="text-gray-400 text-sm">{listing.province}, {listing.country || 'Belgium'}</p>
                  )}
                </div>
              )}

              {/* Features */}
              {listing.features && listing.features.length > 0 && (
                <div className="border-t border-gray-700 pt-4">
                  <h3 className="text-lg font-semibold text-white mb-2">Ozellikler</h3>
                  <ul className="grid grid-cols-2 gap-2">
                    {listing.features.map((feature, idx) => (
                      <li key={idx} className="text-gray-300 flex items-center">
                        <svg className="w-4 h-4 mr-2 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Energy rating */}
              {listing.energyRating && (
                <div className="border-t border-gray-700 pt-4">
                  <h3 className="text-lg font-semibold text-white mb-2">Enerji Sinifi</h3>
                  <span className="inline-block px-3 py-1 bg-gray-700 rounded text-gray-300">
                    {listing.energyRating}
                  </span>
                </div>
              )}

              {/* Source */}
              <div className="border-t border-gray-700 pt-4 mt-4">
                <p className="text-sm text-gray-400">
                  Kaynak: <span className="capitalize">{listing.source}</span>
                  {listing.sourceUrl && (
                    <>
                      {' | '}
                      <a
                        href={listing.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-purple-400 hover:text-purple-300"
                      >
                        Orijinal Ilan
                      </a>
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Right column - Videos and actions */}
          <div className="space-y-6">
            {/* Create video button */}
            <div className="glass-card p-6">
              <h2 className="text-xl font-semibold text-white mb-4">Video Olustur</h2>
              <p className="text-gray-400 text-sm mb-4">
                Bu ilan icin otomatik tanitim videosu olustur
              </p>
              <button
                className="btn-primary w-full"
                onClick={createVideo}
                disabled={videoCreating}
              >
                {videoCreating ? 'Olusturuluyor...' : 'Video Olustur'}
              </button>
            </div>

            {/* Videos */}
            {videos.length > 0 && (
              <div className="glass-card p-6">
                <h2 className="text-xl font-semibold text-white mb-4">Videolar</h2>
                <div className="space-y-4">
                  {videos.map((video) => (
                    <div key={video.id} className="bg-gray-800 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">
                          {video.language} / {video.style}
                        </span>
                        <span className={`text-xs px-2 py-1 rounded ${
                          video.status === 'completed' ? 'bg-green-900 text-green-300' :
                          video.status === 'failed' ? 'bg-red-900 text-red-300' :
                          'bg-yellow-900 text-yellow-300'
                        }`}>
                          {video.status}
                        </span>
                      </div>

                      {video.thumbnailUrl && (
                        <img
                          src={video.thumbnailUrl}
                          alt="Video thumbnail"
                          className="w-full h-32 object-cover rounded mb-2"
                        />
                      )}

                      {video.videoUrl && (
                        <a
                          href={video.videoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-primary inline-flex text-sm w-full justify-center"
                        >
                          Videoyu Izle
                        </a>
                      )}

                      {video.errorMessage && (
                        <p className="text-sm text-red-400 mt-2">{video.errorMessage}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Property info */}
            {listing.yearBuilt && (
              <div className="glass-card p-6">
                <h3 className="text-lg font-semibold text-white mb-2">Detaylar</h3>
                <div className="space-y-2 text-sm">
                  <p className="text-gray-300">
                    <span className="text-gray-400">Insaat Yili:</span> {listing.yearBuilt}
                  </p>
                  {listing.landArea && (
                    <p className="text-gray-300">
                      <span className="text-gray-400">Arsa:</span> {listing.landArea} m²
                    </p>
                  )}
                  <p className="text-gray-300">
                    <span className="text-gray-400">Durum:</span>{' '}
                    <span className={`${
                      listing.status === 'active' ? 'text-green-400' :
                      listing.status === 'sold' || listing.status === 'rented' ? 'text-red-400' :
                      'text-gray-400'
                    }`}>
                      {listing.status === 'active' ? 'Aktif' :
                       listing.status === 'sold' ? 'Satildi' :
                       listing.status === 'rented' ? 'Kiralandi' :
                       listing.status}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

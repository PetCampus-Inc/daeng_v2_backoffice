import { ImageIcon, ImageOffIcon, StarIcon } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/ui/atoms/card';
import { ImageViewerDialog, type ImageViewerImage } from '@/ui/molecules/image-viewer-dialog';
import { cn } from '@/util/cn';
import { formatDate } from '@/util/date-format';
import type {
  ReportBubbleSnapshot,
  ReportDetail,
  ReportEntry,
  ReportProfileSnapshot,
  ReportReviewCurrent,
  ReportReviewSnapshot,
} from '../../type';
import { ReportTargetState } from '../../type/report-target-state';
import { ReportTargetType } from '../../type/report-target-type';
import { REPORT_REASON_LABELS } from '../../type/report-ui';
import { formatPetBreedGender, formatPetName, formatUserName } from '../util/report-detail-format';

/** 리뷰 별점 최대값(명세 `ReportReviewSnapshot.rating`). */
const MAX_RATING = 5;

/** 사진을 눌러 크게 보기 창을 여는 버튼 모양(돋보기 커서·초점 테두리). 문의 대화 썸네일 버튼과 같다. */
const ZOOM_BUTTON_CLASS_NAME =
  'block shrink-0 cursor-zoom-in outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kd-primary focus-visible:outline-solid';

/** 별 5개 중 별점만큼 주황. 화면 낭독기에는 `별점 2점`으로 읽힌다. */
function Rating({ rating }: { rating: number }) {
  return (
    <span className='flex items-center gap-1'>
      <span role='img' aria-label={`별점 ${rating}점`} className='flex gap-0.5'>
        {Array.from({ length: MAX_RATING }, (_, index) => (
          <StarIcon
            key={index}
            aria-hidden
            className={cn(
              'size-4',
              index < rating ? 'fill-kd-primary text-kd-primary' : 'fill-kd-neutral-200 text-kd-neutral-200'
            )}
          />
        ))}
      </span>
      <span aria-hidden className='text-kd-sub font-medium text-kd-foreground-muted'>
        {rating}점
      </span>
    </span>
  );
}

/**
 * 리뷰 사진 하나(104×104). 누르면 크게 보기 창에서 같은 리뷰의 사진을 이어서 넘겨 본다.
 * 작성자가 지워 열리지 않으면 그 자리에 '불러오지 못했어요'를 두고 누를 수 없게 한다.
 */
function ReviewPhoto({ images, index }: { images: ImageViewerImage[]; index: number }) {
  const { url, fileName } = images[index];
  const [hasError, setHasError] = useState(false);
  if (hasError) {
    return (
      <li className='flex size-26 flex-col items-center justify-center gap-1 rounded-kd-2 border border-kd-neutral-200 bg-kd-surface text-kd-foreground-muted'>
        <ImageOffIcon aria-hidden className='size-5 text-kd-neutral-400' />
        <span className='text-kd-caption'>불러오지 못했어요</span>
      </li>
    );
  }
  return (
    <li>
      <ImageViewerDialog images={images} index={index}>
        <button
          type='button'
          aria-label={`${fileName} 크게 보기`}
          className={cn(ZOOM_BUTTON_CLASS_NAME, 'rounded-kd-2')}
        >
          <img
            src={url}
            alt={fileName}
            className='block size-26 rounded-kd-2 border border-kd-border object-cover'
            onError={() => setHasError(true)}
          />
        </button>
      </ImageViewerDialog>
    </li>
  );
}

/** 첫 신고 당시의 리뷰: 유치원 이름·별점, 작성일, 본문, 사진. */
function ReviewSnapshot({ snapshot }: { snapshot: ReportReviewSnapshot }) {
  const images = snapshot.imageUrls.map((url, index) => ({ id: url, url, fileName: `리뷰 사진 ${index + 1}` }));
  return (
    <>
      <div className='flex flex-col gap-2'>
        <div className='flex flex-wrap items-center gap-2.5'>
          <p className='text-kd-title-3 [overflow-wrap:anywhere]'>{snapshot.schoolName}</p>
          <Rating rating={snapshot.rating} />
        </div>
        <p className='text-kd-sub text-kd-foreground-muted tabular-nums'>리뷰 작성 {formatDate(snapshot.writtenAt)}</p>
      </div>
      <div className='flex flex-col gap-3'>
        <p className='text-kd-body whitespace-pre-wrap [overflow-wrap:anywhere]'>{snapshot.content}</p>
        {images.length > 0 && (
          <ul aria-label='리뷰 사진' className='flex flex-wrap gap-2'>
            {images.map((image, index) => (
              <ReviewPhoto key={image.id} images={images} index={index} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/**
 * 강아지 사진. 누르면 크게 보기 창이 열린다.
 * 사진이 없었거나 열리지 않으면 회색 동그라미에 그림 아이콘을 두고 누를 수 없게 한다.
 */
function PetPhoto({ url, petName, className }: { url: string | null; petName: string; className: string }) {
  const [hasError, setHasError] = useState(false);
  if (!url || hasError) {
    return (
      <span
        role='img'
        aria-label={`${petName} 사진 없음`}
        className={cn('flex shrink-0 items-center justify-center rounded-kd-full bg-kd-neutral-200', className)}
      >
        <ImageIcon aria-hidden className='size-1/4 text-kd-neutral-400' />
      </span>
    );
  }
  const fileName = `${petName} 사진`;
  return (
    <ImageViewerDialog images={[{ id: url, url, fileName }]} index={0}>
      <button
        type='button'
        aria-label={`${fileName} 크게 보기`}
        className={cn(ZOOM_BUTTON_CLASS_NAME, 'rounded-kd-full')}
      >
        <img
          src={url}
          alt={fileName}
          className={cn('block rounded-kd-full object-cover', className)}
          onError={() => setHasError(true)}
        />
      </button>
    </ImageViewerDialog>
  );
}

/** 첫 신고 당시의 말풍선: 작성 강아지, 작성·만료(예정) 시각, 말풍선 내용. */
function BubbleSnapshot({ snapshot, isShowing }: { snapshot: ReportBubbleSnapshot; isShowing: boolean }) {
  // 노출 중이면 '만료 예정', 아니면 '만료'로 쓴다(서버의 대상 상태 기준). 말풍선은 24시간이라 볼 때쯤엔 이미 지났다.
  const isExpired = !isShowing;
  const times = [
    snapshot.writtenAt && `말풍선 작성 ${formatDate(snapshot.writtenAt, true)}`,
    snapshot.expiresAt && `${isExpired ? '만료' : '만료 예정'} ${formatDate(snapshot.expiresAt, true)}`,
  ].filter(Boolean);
  return (
    <>
      <div className='flex items-center gap-3'>
        <PetPhoto url={snapshot.petImageUrl} petName={snapshot.petName} className='size-11' />
        <div className='flex min-w-0 flex-col gap-0.5'>
          <p className='text-kd-title-3 [overflow-wrap:anywhere]'>{formatPetName(snapshot.petName, snapshot.petAge)}</p>
          {times.length > 0 && <p className='text-kd-sub text-kd-foreground-muted tabular-nums'>{times.join(' · ')}</p>}
        </div>
      </div>
      <p className='w-fit max-w-full rounded-kd-4 bg-kd-surface px-4.5 py-3.5 text-kd-title-3 font-medium whitespace-pre-wrap [overflow-wrap:anywhere]'>
        {snapshot.content}
      </p>
    </>
  );
}

/** 첫 신고 당시의 멍이웃 프로필: 사진, 이름·나이, 견종·성별. */
function ProfileSnapshot({ snapshot }: { snapshot: ReportProfileSnapshot }) {
  const breedGender = formatPetBreedGender(snapshot.petBreed, snapshot.petGender);
  return (
    <div className='flex items-center gap-4'>
      <PetPhoto url={snapshot.petImageUrl} petName={snapshot.petName} className='size-24' />
      <div className='flex min-w-0 flex-col gap-1'>
        <p className='text-kd-title-3 [overflow-wrap:anywhere]'>{formatPetName(snapshot.petName, snapshot.petAge)}</p>
        {breedGender && <p className='text-kd-sub text-kd-foreground-muted'>{breedGender}</p>}
      </div>
    </div>
  );
}

function CurrentContent({ current }: { current: NonNullable<ReportDetail['current']> }) {
  return (
    <section
      aria-label='지금 내용'
      className='flex flex-col gap-4 rounded-kd-2 border border-kd-primary/30 bg-kd-surface px-4 py-3.5'
    >
      <p className='text-kd-caption font-medium text-kd-primary'>지금 내용</p>
      {current.type === ReportTargetType.REVIEW && <ReviewCurrent current={current} />}
      {current.type === ReportTargetType.NEIGHBOR_BUBBLE && (
        <>
          <p className='text-kd-sub text-kd-foreground-muted tabular-nums'>
            말풍선 작성 {formatDate(current.writtenAt, true)} · 만료 {formatDate(current.expiresAt, true)}
          </p>
          <p className='text-kd-body whitespace-pre-wrap [overflow-wrap:anywhere]'>{current.content}</p>
        </>
      )}
      {current.type === ReportTargetType.NEIGHBOR_PROFILE && (
        <div className='flex items-center gap-3'>
          <PetPhoto url={current.petImageUrl} petName={current.petName} className='size-16' />
          <p className='text-kd-title-3 [overflow-wrap:anywhere]'>{current.petName}</p>
        </div>
      )}
    </section>
  );
}

function ReviewCurrent({ current }: { current: ReportReviewCurrent }) {
  const images = current.imageUrls.map((url, index) => ({ id: url, url, fileName: `리뷰 사진 ${index + 1}` }));
  return (
    <>
      <Rating rating={current.rating} />
      <p className='text-kd-body whitespace-pre-wrap [overflow-wrap:anywhere]'>{current.content}</p>
      {images.length > 0 && (
        <ul aria-label='리뷰 사진' className='flex flex-wrap gap-2'>
          {images.map((image, index) => (
            <ReviewPhoto key={image.id} images={images} index={index} />
          ))}
        </ul>
      )}
    </>
  );
}

/** 신고 1건의 신고자·접수일시·사유·상세 내용. 2건 이상이면 '최근 신고'로 부른다. */
function LatestReport({ entry, isLatestOfMany }: { entry: ReportEntry; isLatestOfMany: boolean }) {
  return (
    <section
      aria-label={isLatestOfMany ? '최근 신고' : '신고'}
      className='flex flex-col gap-6 rounded-kd-2 border border-kd-neutral-200 bg-kd-surface px-4 py-3.5'
    >
      <p className='text-kd-caption text-kd-foreground-muted tabular-nums'>
        {isLatestOfMany ? '최근 신고' : '신고'} · {formatUserName(entry.reporterName)} ·{' '}
        {formatDate(entry.reportedAt, true)}
      </p>
      <dl className='flex flex-col gap-4'>
        <div className='flex flex-col gap-0.5'>
          <dt className='text-kd-caption text-kd-foreground-muted'>신고 사유</dt>
          <dd className='text-kd-body font-medium'>{REPORT_REASON_LABELS[entry.reason]}</dd>
        </div>
        <div className='flex flex-col gap-0.5'>
          <dt className='text-kd-caption text-kd-foreground-muted'>상세 내용</dt>
          <dd
            className={cn(
              'text-kd-body whitespace-pre-wrap [overflow-wrap:anywhere]',
              entry.detail ? 'font-medium' : 'text-kd-foreground-muted'
            )}
          >
            {entry.detail ?? '상세 내용 없음'}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/**
 * ③ 신고된 내용. 첫 신고 당시 대상(스냅샷)과 가장 최근 신고 1건을 함께 보여 준다.
 * 신고 뒤 작성자가 고쳤으면 머리 오른쪽에 수정일을 쓴다.
 */
export function ReportedContent({ report }: { report: ReportDetail }) {
  const { snapshot } = report;
  return (
    <Card>
      {/* 신고 상세 카드는 제목 아래 구분선 없이 제목과 내용 사이를 띄운다(Figma). */}
      <CardHeader className='border-b-0 pt-6 pb-0'>
        <CardTitle>신고된 내용</CardTitle>
        <p className='text-kd-caption text-kd-foreground-muted tabular-nums'>
          {report.modifiedAt ? `${formatDate(report.modifiedAt)} 수정됨` : '첫 신고 당시 내용이에요'}
        </p>
      </CardHeader>
      <CardContent className='flex flex-col gap-5 pt-5'>
        {snapshot.type === ReportTargetType.REVIEW && <ReviewSnapshot snapshot={snapshot} />}
        {snapshot.type === ReportTargetType.NEIGHBOR_BUBBLE && (
          <BubbleSnapshot
            snapshot={snapshot}
            isShowing={
              report.targetState === ReportTargetState.VISIBLE ||
              report.targetState === ReportTargetState.HIDDEN_FROM_REPORTERS
            }
          />
        )}
        {snapshot.type === ReportTargetType.NEIGHBOR_PROFILE && <ProfileSnapshot snapshot={snapshot} />}
        {report.modifiedAt && report.current && <CurrentContent current={report.current} />}
        <LatestReport entry={report.reports[0]} isLatestOfMany={report.reports.length > 1} />
      </CardContent>
    </Card>
  );
}

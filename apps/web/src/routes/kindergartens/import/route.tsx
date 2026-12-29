import { useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router';
import { toast } from 'sonner';

import { Button } from '@/ui/atoms/button';
import { Card } from '@/ui/atoms/card';
import { Input } from '@/ui/atoms/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/atoms/table';
import { useLeaveGuard } from '@/store/leave-guard';
import type { ApiError } from '@/type/api';
import { ConfirmDialog } from '@/ui/molecules/confirm-dialog';
import { cn } from '@/util/cn';
import { formatDocumentTitle } from '@/util/page-config';
import { getExistingPlaceIds, useImportKindergartens } from './api/import-kindergartens';
import type { CollectedKindergarten, DuplicatePolicy, KindergartenWarning } from './type/collected-kindergarten';
import {
  applyEditsToRaw,
  findDuplicatePlaceIds,
  getKindergartenWarnings,
  parseCollectedKindergartens,
} from './util/collected-kindergarten';

type EditableField = 'name' | 'address' | 'phone';

/** 서버가 준 오류 코드·메시지를 그대로 보여 줘야 원인을 바로 알 수 있다. */
function describeImportError(error: unknown): string {
  if (axios.isAxiosError<ApiError>(error)) {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const message = error.response?.data?.message || error.response?.data?.errorMessage;
    const detail = [status ? `HTTP ${status}` : '', code, message].filter(Boolean).join(' · ');
    if (detail) return `반영에 실패했습니다. ${detail} 검수 내용은 그대로 남아 있습니다.`;
  }
  return '반영에 실패했습니다. 검수 내용은 그대로 남아 있습니다.';
}

function WarningMark({ warnings }: { warnings: KindergartenWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <span
      role='img'
      aria-label={warnings.map((warning) => warning.message).join(' ')}
      title={warnings.map((warning) => warning.message).join('\n')}
    >
      ⚠️{' '}
    </span>
  );
}

/** 기획자가 로컬 수집한 유치원 JSON을 올려 표로 검수하고 반영하는 화면. */
export default function KindergartenImportRoute() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const existingScanIdRef = useRef(0);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<CollectedKindergarten[]>([]);
  const [excludedRowIds, setExcludedRowIds] = useState<ReadonlySet<string>>(new Set());
  const [existingPlaceIds, setExistingPlaceIds] = useState<ReadonlySet<string>>(new Set());
  const [existingNotice, setExistingNotice] = useState('');
  const [isExistingScanPending, setIsExistingScanPending] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isWarningsOnly, setIsWarningsOnly] = useState(false);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('SKIP');
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [importedSummary, setImportedSummary] = useState('');
  const importMutation = useImportKindergartens();

  useLeaveGuard({
    isDirty,
    description: '검수 중인 수정·제외 내용을 버립니다.',
    discard: () => {
      setRows([]);
      setFileName('');
      setExcludedRowIds(new Set());
      setIsDirty(false);
    },
  });

  const duplicatePlaceIds = useMemo(() => findDuplicatePlaceIds(rows), [rows]);
  const warningsByRowId = useMemo(() => {
    const map = new Map<string, KindergartenWarning[]>();
    for (const row of rows) map.set(row.rowId, getKindergartenWarnings(row, duplicatePlaceIds, existingPlaceIds));
    return map;
  }, [rows, duplicatePlaceIds, existingPlaceIds]);

  const warningRowCount = rows.filter((row) => (warningsByRowId.get(row.rowId)?.length ?? 0) > 0).length;
  const duplicateRowCount = rows.filter((row) =>
    warningsByRowId
      .get(row.rowId)
      ?.some((warning) => warning.code === 'DUPLICATE_IN_FILE' || warning.code === 'DUPLICATE_EXISTING')
  ).length;
  const targetRows = rows.filter((row) => !excludedRowIds.has(row.rowId));
  const targetWarningCount = targetRows.filter((row) => (warningsByRowId.get(row.rowId)?.length ?? 0) > 0).length;
  const visibleRows = isWarningsOnly ? rows.filter((row) => (warningsByRowId.get(row.rowId)?.length ?? 0) > 0) : rows;

  const handleSelectFile = async (file: File) => {
    try {
      const parsed = parseCollectedKindergartens(await file.text());
      setRows(parsed);
      setFileName(file.name);
      setExcludedRowIds(new Set());
      setImportedSummary('');
      setIsDirty(false);
      const scanId = ++existingScanIdRef.current;
      setIsExistingScanPending(true);
      setExistingNotice('기존 등록 데이터와 중복을 확인하는 중입니다.');
      try {
        const { placeIds, isTruncated } = await getExistingPlaceIds();
        if (scanId !== existingScanIdRef.current) return;
        setExistingPlaceIds(placeIds);
        setExistingNotice(
          isTruncated
            ? '기존 등록 데이터가 많아 일부만 중복 확인했습니다. 나머지는 반영 시 서버가 다시 확인합니다.'
            : ''
        );
      } catch {
        if (scanId !== existingScanIdRef.current) return;
        setExistingPlaceIds(new Set());
        setExistingNotice('기존 등록 데이터 조회에 실패해 중복 확인을 못 했습니다. 반영 시 서버가 다시 확인합니다.');
      } finally {
        if (scanId === existingScanIdRef.current) setIsExistingScanPending(false);
      }
    } catch (error) {
      toast.error(error instanceof Error ? `JSON을 읽지 못했습니다. ${error.message}` : 'JSON을 읽지 못했습니다.');
    }
  };

  const handleEditCell = (rowId: string, field: EditableField, value: string) => {
    setIsDirty(true);
    setRows((previous) => previous.map((row) => (row.rowId === rowId ? { ...row, [field]: value } : row)));
  };

  const handleToggleExcluded = (rowId: string, isExcluded: boolean) => {
    setIsDirty(true);
    setExcludedRowIds((previous) => {
      const next = new Set(previous);
      if (isExcluded) next.add(rowId);
      else next.delete(rowId);
      return next;
    });
  };

  const handleImport = () => {
    if (isExistingScanPending) return;
    importMutation.mutate(
      {
        fileName,
        duplicatePolicy,
        items: targetRows.map((row) => ({
          data: applyEditsToRaw(row),
          warningCodes: (warningsByRowId.get(row.rowId) ?? []).map((warning) => warning.code),
        })),
      },
      {
        onSuccess: (result) => {
          setIsConfirmOpen(false);
          setIsDirty(false);
          setImportedSummary(
            `반영 완료: 요청 ${result.requestedCount}건, 신규 ${result.importedCount}건, 덮어씀 ${result.overwrittenCount}건, 건너뜀 ${result.skippedCount}건, ⚠️ 포함 ${result.warningCount}건 (이력 ID ${result.importId})`
          );
          toast.success('수집 데이터를 반영했습니다.');
        },
        onError: (error) => {
          setIsConfirmOpen(false);
          toast.error(describeImportError(error));
        },
      }
    );
  };

  const cellWarnings = (row: CollectedKindergarten, field: KindergartenWarning['field']) =>
    (warningsByRowId.get(row.rowId) ?? []).filter((warning) => warning.field === field);

  const renderEditableCell = (row: CollectedKindergarten, field: EditableField, label: string) => (
    <TableCell>
      <WarningMark warnings={cellWarnings(row, field)} />
      <Input
        aria-label={`${row.name || row.placeId || '업체'} ${label}`}
        className='min-w-36'
        value={row[field]}
        onChange={(event) => handleEditCell(row.rowId, field, event.target.value)}
      />
    </TableCell>
  );

  return (
    <>
      <title>{formatDocumentTitle('유치원 수집 데이터 업로드')}</title>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-kd-title-1'>유치원 수집 데이터 업로드</h1>
          <p className='mt-1 text-kd-sub text-kd-foreground-muted'>
            로컬에서 수집한 지역 JSON을 올려 표로 검수한 뒤 반영합니다. ⚠️가 있어도 그대로 반영할 수 있습니다.
          </p>
        </div>
        <Button asChild variant='outline'>
          <Link to='/kindergartens'>유치원 목록으로</Link>
        </Button>
      </div>

      <Card className='mt-6 gap-0 overflow-hidden'>
        <div className='flex flex-wrap items-center gap-2 p-4'>
          <input
            ref={fileInputRef}
            type='file'
            accept='.json,application/json'
            className='sr-only'
            aria-label='수집 JSON 파일 선택'
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleSelectFile(file);
              event.target.value = '';
            }}
          />
          <Button type='button' onClick={() => fileInputRef.current?.click()}>
            JSON 파일 선택
          </Button>
          {fileName && <span className='text-kd-sub text-kd-foreground-muted'>{fileName}</span>}
          {rows.length > 0 && (
            <>
              <p role='status' className='text-kd-sub tabular-nums'>
                전체 {rows.length.toLocaleString('ko-KR')}건 · ⚠️ {warningRowCount.toLocaleString('ko-KR')}건 · 중복{' '}
                {duplicateRowCount.toLocaleString('ko-KR')}건 · 반영 대상 {targetRows.length.toLocaleString('ko-KR')}건
              </p>
              <label className='ml-auto flex items-center gap-2 text-kd-sub'>
                <input
                  type='checkbox'
                  checked={isWarningsOnly}
                  onChange={(event) => setIsWarningsOnly(event.target.checked)}
                />
                ⚠️ 행만 보기
              </label>
              <label className='flex items-center gap-2 text-kd-sub'>
                중복 처리
                <select
                  aria-label='중복 처리 방식'
                  className='h-9 rounded-md border border-kd-border bg-transparent px-2'
                  value={duplicatePolicy}
                  onChange={(event) => setDuplicatePolicy(event.target.value as DuplicatePolicy)}
                >
                  <option value='SKIP'>건너뛰기</option>
                  <option value='OVERWRITE'>덮어쓰기</option>
                </select>
              </label>
              <Button
                type='button'
                disabled={targetRows.length === 0 || importMutation.isPending || isExistingScanPending}
                onClick={() => setIsConfirmOpen(true)}
              >
                {isExistingScanPending ? '중복 확인 중…' : '전체 반영'}
              </Button>
            </>
          )}
        </div>
        {existingNotice && (
          <p role='status' className='border-t border-kd-border px-4 py-2 text-kd-sub text-kd-warning-foreground'>
            {existingNotice}
          </p>
        )}
        {importedSummary && (
          <p role='status' className='border-t border-kd-border px-4 py-2 text-kd-sub text-kd-success-foreground'>
            {importedSummary}
          </p>
        )}
        {rows.length === 0 ? (
          <p className='border-t border-kd-border px-4 py-14 text-center text-kd-foreground-muted'>
            수집 JSON 파일을 선택하면 전체 데이터가 표로 표시됩니다.
          </p>
        ) : (
          <Table scrollLabel='수집 데이터 검수 표 가로 스크롤'>
            <caption className='sr-only'>수집 데이터 검수 표</caption>
            <TableHeader>
              <TableRow>
                {['제외', '업체명', '주소', '전화번호', '영업시간', '가격', '사진', '좌표', '상태'].map((label) => (
                  <TableHead key={label}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((row) => {
                const warnings = warningsByRowId.get(row.rowId) ?? [];
                const isExcluded = excludedRowIds.has(row.rowId);
                return (
                  <TableRow key={row.rowId} className={cn(isExcluded && 'opacity-50')}>
                    <TableCell>
                      <input
                        type='checkbox'
                        aria-label={`${row.name || row.placeId || '업체'} 반영에서 제외`}
                        checked={isExcluded}
                        onChange={(event) => handleToggleExcluded(row.rowId, event.target.checked)}
                      />
                    </TableCell>
                    {renderEditableCell(row, 'name', '업체명')}
                    {renderEditableCell(row, 'address', '주소')}
                    {renderEditableCell(row, 'phone', '전화번호')}
                    <TableCell>
                      <WarningMark warnings={cellWarnings(row, 'businessHours')} />
                      {row.businessHours || '-'}
                    </TableCell>
                    <TableCell>
                      <WarningMark warnings={cellWarnings(row, 'price')} />
                      {row.price || '-'}
                    </TableCell>
                    <TableCell>
                      <WarningMark warnings={cellWarnings(row, 'photos')} />
                      {row.photoCount}장
                    </TableCell>
                    <TableCell>
                      <WarningMark warnings={cellWarnings(row, 'coordinates')} />
                      {row.latitude !== null && row.longitude !== null
                        ? `${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)}`
                        : '-'}
                    </TableCell>
                    <TableCell>
                      <WarningMark warnings={cellWarnings(row, 'status')} />
                      <WarningMark warnings={cellWarnings(row, 'placeId')} />
                      {warnings.length === 0 ? '정상' : `⚠️ ${warnings.length}개`}
                      <span className='block text-kd-caption text-kd-foreground-muted'>
                        {row.placeId ? `장소 ID ${row.placeId}` : '장소 ID 없음'}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <ConfirmDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        title='수집 데이터를 반영할까요?'
        description={`반영 대상 ${targetRows.length}건 중 ⚠️가 있는 건이 ${targetWarningCount}건입니다. ⚠️가 있어도 그대로 반영되며, 경고 이력은 함께 저장됩니다. 중복은 ${duplicatePolicy === 'OVERWRITE' ? '덮어씁니다' : '건너뜁니다'}.`}
        cancelLabel='취소'
        confirmLabel='반영'
        areButtonsDisabled={importMutation.isPending || isExistingScanPending}
        closeOnConfirm={false}
        onConfirm={handleImport}
      />
    </>
  );
}

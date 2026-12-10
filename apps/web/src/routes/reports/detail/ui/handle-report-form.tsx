import { useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useRef, useState, type SubmitEvent } from 'react';
import { handleApiError } from '@/api/handle-api-error';
import { useAuthStore } from '@/store/auth';
import { useLeaveGuard } from '@/store/leave-guard';
import { Button } from '@/ui/atoms/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/ui/atoms/card';
import { Field, FieldCounter, FieldError, FieldGroup, FieldLabel } from '@/ui/atoms/field';
import { RadioGroup, RadioGroupItem } from '@/ui/atoms/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/atoms/select';
import { showErrorToast, showSuccessToast } from '@/ui/atoms/sonner';
import { Textarea } from '@/ui/atoms/textarea';
import { ConfirmDialog } from '@/ui/molecules/confirm-dialog';
import { countCharacters } from '@/util/profile';
import { reportDetailQueryOptions, useHandleReport } from '../../api/report-query';
import type { ReportDetail } from '../../type';
import { ReportAction } from '../../type/report-action';
import { ReportConflictErrorCode } from '../../type/report-conflict-error-code';
import type { ReportReason } from '../../type/report-reason';
import { REPORT_REASON_LABELS, REPORT_REASONS_BY_TARGET_TYPE } from '../../type/report-ui';
import {
  REPORT_ACTION_CONFIRM_LABELS,
  REPORT_ACTION_CONFIRM_TITLES,
  REPORT_ACTION_LABELS,
  REPORT_MEMO_MAX_LENGTH,
} from '../type/report-detail-ui';
import {
  formatActionConfirmDescription,
  formatHandleNotice,
  formatPendingNotification,
  getActionOptions,
} from '../util/report-detail-format';
import { HandleConfirmSummary } from './handle-confirm-summary';

/** 서버가 준 거부 사유 코드를 읽는다. */
const getReportErrorCode = (error: unknown) =>
  axios.isAxiosError<{ code?: string }>(error) ? error.response?.data?.code : undefined;

/** 메모가 최대 글자 수를 넘으면 줄일 글자 수를 알려 준다. */
const getMemoLengthError = (memo: string) => {
  const overflow = countCharacters(memo) - REPORT_MEMO_MAX_LENGTH;
  return overflow > 0
    ? `메모는 ${REPORT_MEMO_MAX_LENGTH}자까지 입력할 수 있습니다. ${overflow}자를 줄여 주세요.`
    : null;
};

/**
 * ⑥ 처리하기. 조치(대상 유형마다 다름)를 고르고, 조치 없음이 아니면 위반 사유를, 필요하면 운영 메모를 남긴다.
 * 결과는 접수 중인 신고 전체에 같이 적용된다. 고를 수 있는 조치가 조치 없음뿐이면 미리 골라 둔다.
 */
export function HandleReportForm({ report }: { report: ReportDetail }) {
  const currentEmail = useAuthStore((state) => state.user?.email) ?? '';
  const queryClient = useQueryClient();
  const handleMutation = useHandleReport(currentEmail);
  const options = getActionOptions(report);
  const enabledActions = options.filter((option) => !option.isDisabled).map((option) => option.action);
  const [action, setAction] = useState<ReportAction | null>(enabledActions.length === 1 ? enabledActions[0] : null);
  // 위반 사유는 가장 많이 들어온 사유로 시작한다. 다른 대상 유형의 사유는 고르지 않는다.
  const reasonChoices = REPORT_REASONS_BY_TARGET_TYPE[report.targetType];
  const [violationReason, setViolationReason] = useState<ReportReason>(
    report.reasonCounts.find(({ reason }) => reasonChoices.includes(reason))?.reason ?? reasonChoices[0]
  );
  const [memo, setMemo] = useState('');
  const [hasActionError, setHasActionError] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const submitPendingRef = useRef(false);
  const actionGroupRef = useRef<HTMLDivElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const memoLengthError = getMemoLengthError(memo);
  const isNoAction = action === ReportAction.NO_ACTION;
  const isPending = handleMutation.isPending;
  // 쓰던 메모가 있으면 화면 이동 전에 앱 이탈 확인창을 거친다.
  useLeaveGuard({ isDirty: memo !== '', description: '저장하지 않은 메모를 버립니다.', discard: () => setMemo('') });

  /** 입력을 확인한 뒤 바로 보내지 않고 확인창을 연다. */
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitPendingRef.current || memoLengthError) return;
    if (!action) {
      setHasActionError(true);
      // 오류 문장이 보이도록 고를 수 있는 첫 조치로 초점을 옮긴다.
      actionGroupRef.current?.querySelector<HTMLButtonElement>('[role=radio]:not(:disabled)')?.focus();
      return;
    }
    setIsConfirmOpen(true);
  };

  /** 처리 결과를 보낸다. 그 사이 다른 팀원이 처리했거나 조치를 고를 수 없게 됐으면 최신 상태를 다시 읽는다. */
  const handleConfirmReport = async () => {
    if (submitPendingRef.current || !action) return;
    submitPendingRef.current = true;
    try {
      await handleMutation.mutateAsync({
        id: report.id,
        data: { action, violationReason: isNoAction ? null : violationReason, memo: memo.trim() || null },
      });
      setMemo('');
      showSuccessToast('신고를 처리했습니다.');
    } catch (error) {
      await handleApiError(error, {
        toastOptions: { duration: Infinity },
        onError: async (error) => {
          const code = getReportErrorCode(error);
          if (
            code !== ReportConflictErrorCode.REPORT_ALREADY_HANDLED &&
            code !== ReportConflictErrorCode.REPORT_ACTION_UNAVAILABLE
          ) {
            return false;
          }
          await queryClient.invalidateQueries({ queryKey: reportDetailQueryOptions(currentEmail, report.id).queryKey });
          showErrorToast(
            code === ReportConflictErrorCode.REPORT_ALREADY_HANDLED
              ? '다른 팀원이 먼저 처리한 신고입니다.'
              : '대상 상태가 바뀌어 고른 조치를 적용할 수 없습니다.'
          );
          return true;
        },
      });
    } finally {
      submitPendingRef.current = false;
    }
  };

  return (
    <Card>
      {/* 신고 상세 카드는 제목 아래 구분선 없이 제목과 내용 사이를 띄운다(Figma). */}
      <CardHeader className='border-b-0 pt-6 pb-0'>
        <CardTitle>처리하기</CardTitle>
      </CardHeader>
      <CardContent className='pt-5'>
        <form aria-busy={isPending} onSubmit={handleSubmit} noValidate className='flex flex-col gap-5'>
          <FieldGroup>
            <Field invalid={hasActionError}>
              <FieldLabel>조치</FieldLabel>
              <RadioGroup
                ref={actionGroupRef}
                value={action ?? ''}
                onValueChange={(value) => {
                  setAction(value as ReportAction);
                  setHasActionError(false);
                }}
                disabled={isPending}
                className='flex-col flex-nowrap'
              >
                {options.map((option) => (
                  <RadioGroupItem
                    key={option.action}
                    value={option.action}
                    disabled={option.isDisabled}
                    // 화면 낭독기는 조치 이름을 이름으로, 설명을 덧붙임 설명으로 읽는다.
                    aria-labelledby={`report-action-${option.action}-label`}
                    aria-describedby={`report-action-${option.action}-description`}
                    className='h-auto! flex-col items-start gap-1 px-4 py-3 text-left whitespace-normal'
                  >
                    <span id={`report-action-${option.action}-label`}>{REPORT_ACTION_LABELS[option.action]}</span>
                    <span
                      id={`report-action-${option.action}-description`}
                      className='text-kd-caption font-normal text-kd-foreground-muted in-data-[state=checked]:text-kd-neutral-300'
                    >
                      {option.description}
                    </span>
                  </RadioGroupItem>
                ))}
              </RadioGroup>
              <FieldError>{hasActionError ? '조치를 골라 주세요.' : null}</FieldError>
            </Field>
            {action && !isNoAction && (
              <Field>
                <FieldLabel>위반 사유</FieldLabel>
                <Select
                  value={violationReason}
                  onValueChange={(value) => setViolationReason(value as ReportReason)}
                  disabled={isPending}
                >
                  <SelectTrigger className='w-full'>
                    <SelectValue>{REPORT_REASON_LABELS[violationReason]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {reasonChoices.map((reason) => (
                      <SelectItem key={reason} value={reason}>
                        {REPORT_REASON_LABELS[reason]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field invalid={!!memoLengthError}>
              <FieldLabel>메모 (선택)</FieldLabel>
              <Textarea
                value={memo}
                readOnly={isPending}
                placeholder='운영팀만 볼 수 있어요. 사용자에게 보내지 않아요.'
                onChange={(event) => setMemo(event.target.value)}
              />
              <div className='flex items-start justify-between gap-3'>
                <FieldError>{memoLengthError}</FieldError>
                <FieldCounter
                  className='ml-auto shrink-0 whitespace-nowrap'
                  current={countCharacters(memo)}
                  max={REPORT_MEMO_MAX_LENGTH}
                />
              </div>
            </Field>
          </FieldGroup>
          <p className='rounded-kd-3 bg-kd-surface px-4 py-3 text-kd-sub text-kd-foreground-muted'>
            {formatHandleNotice(report, action)}
          </p>
          <Button ref={submitButtonRef} type='submit' disabled={isPending || !!memoLengthError} className='w-full'>
            {isPending ? '처리 중…' : '처리하기'}
          </Button>
        </form>
        {/* 조치마다 제목·설명·확인 버튼이 다르다(Figma 조치별 확인 모달). */}
        <ConfirmDialog
          open={isConfirmOpen}
          onOpenChange={setIsConfirmOpen}
          title={action ? REPORT_ACTION_CONFIRM_TITLES[action] : ''}
          description={action && formatActionConfirmDescription(report, action)}
          cancelLabel='취소'
          // 확인창은 버튼이 직접 연 창이 아니라서, 닫히면 초점을 처리하기 버튼으로 직접 돌려놓는다.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            submitButtonRef.current?.focus();
          }}
          confirmLabel={action ? REPORT_ACTION_CONFIRM_LABELS[action] : ''}
          onConfirm={() => void handleConfirmReport()}
        >
          {action && (
            <HandleConfirmSummary
              violationReason={isNoAction ? null : REPORT_REASON_LABELS[violationReason]}
              notification={formatPendingNotification(report, action)}
            />
          )}
        </ConfirmDialog>
      </CardContent>
    </Card>
  );
}

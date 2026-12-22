import { HttpErrorResponse } from '@angular/common/http';

import { parseApiError } from '../../../../core/models/api-error.model';
import { errorCode, extractErrorDetail } from './catalog-import-export.facade';

/** What the pages really receive: the interceptor turns every failed call into an ApiError. */
const failed = (status: number, error: unknown) => parseApiError(new HttpErrorResponse({ status, error }));

describe('extractErrorDetail', () => {
  it("shows the server's own explanation of a refused request", () => {
    const error = failed(400, { type: 'BulkEdit.Stale', title: 'Bad Request', detail: 'The catalog changed.' });
    expect(extractErrorDetail(error, 'fallback')).toBe('The catalog changed.');
    expect(errorCode(error)).toBe('BulkEdit.Stale');
  });

  it('keeps the page wording when the server broke or never answered', () => {
    expect(extractErrorDetail(failed(500, { detail: 'NullReferenceException' }), 'fallback')).toBe('fallback');
    expect(extractErrorDetail(failed(0, null), 'fallback')).toBe('fallback');
    expect(extractErrorDetail(failed(502, '<html>'), 'fallback')).toBe('fallback');
    expect(errorCode(new Error('x'))).toBe('');
  });
});

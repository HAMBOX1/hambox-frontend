import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { CategoryApiService } from '../../../../features/catalog/services/category-api.service';
import { CategoryPickerComponent } from './category-picker.component';

describe('CategoryPickerComponent', () => {
  it('names the categories that were chosen before it was opened, asking for each once', async () => {
    const getCategoryById = vi.fn((id: string) => (id === 'gone' ? throwError(() => new Error('404')) : of({ id, nameEn: `Name of ${id}` })));
    TestBed.configureTestingModule({ imports: [CategoryPickerComponent], providers: [provideTranslateService(), { provide: CategoryApiService, useValue: { getCategoryById } }] });
    const fixture = TestBed.createComponent(CategoryPickerComponent);
    fixture.componentRef.setInput('value', ['c1', 'gone']);
    await fixture.whenStable();
    fixture.componentRef.setInput('value', ['c1', 'gone', 'c2']);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Name of c1');
    expect(fixture.nativeElement.textContent).toContain('Name of c2');
    expect(fixture.nativeElement.textContent).toContain('gone');
    expect(getCategoryById.mock.calls.map(([id]) => id)).toEqual(['c1', 'gone', 'c2']);
  });
});

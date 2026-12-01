import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTestDependencies } from '../../testing/test-providers';
import { FooterComponent } from './footer.component';

describe('FooterComponent', () => {
  let component: FooterComponent;
  let fixture: ComponentFixture<FooterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FooterComponent],
      providers: provideTestDependencies(),
    }).compileComponents();

    fixture = TestBed.createComponent(FooterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('formats the visit count with thousands separators', () => {
    expect(FooterComponent.formatVisits('41125')).toBe('41.125');
    expect(FooterComponent.formatVisits(1234567)).toBe('1.234.567');
  });

  it('hides an empty or invalid visit count', () => {
    expect(FooterComponent.formatVisits(null)).toBeNull();
    expect(FooterComponent.formatVisits('')).toBeNull();
    expect(FooterComponent.formatVisits('n/a')).toBeNull();
    expect(FooterComponent.formatVisits(0)).toBeNull();
  });
});

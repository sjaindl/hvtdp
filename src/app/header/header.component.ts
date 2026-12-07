import {
  AnimationCallbackEvent,
  Component,
  ElementRef,
  HostListener,
  inject,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs';
import { CLUB_NAV, HIGHLIGHTS_NAV, MAIN_NAV, NavItem, SOCIAL_LINKS } from '../shared/navigation';
import { STARTING_ELEVEN_URL } from '../shared/seasons';
import { ScrollLockService } from '../ui/scroll-lock/scroll-lock.service';
import { SlidingIndicatorDirective } from '../ui/sliding-indicator/sliding-indicator.directive';
import { ThemeService } from '../ui/theme/theme.service';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterModule, NgTemplateOutlet, SlidingIndicatorDirective],
  // Sticky on the host: inside the host (only as tall as the header) the header itself could never stick.
  host: { class: 'sticky top-0 z-40 block' },
})
export class HeaderComponent {
  private router = inject(Router);
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private scrollLock = inject(ScrollLockService);
  readonly themeService = inject(ThemeService);

  readonly mainNav = MAIN_NAV;
  readonly highlightsNav = HIGHLIGHTS_NAV;
  readonly clubNav = CLUB_NAV;
  readonly socialLinks = SOCIAL_LINKS;
  readonly startingElevenUrl = STARTING_ELEVEN_URL;

  readonly mobileMenuOpen = signal(false);
  readonly moreMenuOpen = signal(false);
  readonly currentUrl = signal('');
  /** Set when a navigation closes a menu: the route transition animates it out instead (see styles.css). */
  private closeWithoutAnimation = false;

  constructor() {
    this.currentUrl.set(this.router.url);
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.currentUrl.set((event as NavigationEnd).urlAfterRedirects);
        this.closeMenus(true);
      });
  }

  isActive(item: NavItem): boolean {
    if (item.external) return false;
    return this.currentUrl() === item.match || this.currentUrl().startsWith(item.match + '/');
  }

  mobileItemClass(item: NavItem): string {
    return this.isActive(item) ? 'bg-pink-50 text-pink-700' : 'text-gray-900 hover:bg-gray-50';
  }

  get moreActive(): boolean {
    return [...this.highlightsNav, ...this.clubNav].some((item) => this.isActive(item));
  }

  toggleMobileMenu() {
    this.mobileMenuOpen.set(!this.mobileMenuOpen());
    if (this.mobileMenuOpen()) {
      this.scrollLock.lock(this);
    } else {
      this.scrollLock.unlock(this);
    }
  }

  closeMenus(forNavigation = false) {
    this.closeWithoutAnimation = forNavigation && (this.mobileMenuOpen() || this.moreMenuOpen());
    this.mobileMenuOpen.set(false);
    this.moreMenuOpen.set(false);
    this.scrollLock.unlock(this);
  }

  /** Leave animation of the menus; skipped when a navigation closes them, so the new page has no menu. */
  onMenuLeave(event: AnimationCallbackEvent, leaveClass: string) {
    if (this.closeWithoutAnimation) {
      this.closeWithoutAnimation = false;
      event.animationComplete();
      return;
    }
    event.target.addEventListener('animationend', () => event.animationComplete(), { once: true });
    event.target.classList.add(leaveClass);
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.closeMenus();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (this.moreMenuOpen() && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.moreMenuOpen.set(false);
    }
  }
}

import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PanelOptionsModalComponent } from './panel-options-modal.component';

describe('PanelOptionsModalComponent', () => {
  let component: PanelOptionsModalComponent;
  let fixture: ComponentFixture<PanelOptionsModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelOptionsModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelOptionsModalComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

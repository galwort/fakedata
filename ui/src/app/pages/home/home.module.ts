import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { HomePage } from './home.page';

import { HomePageRoutingModule } from './home-routing.module';
import { SparkleComponent } from 'src/app/shared/sparkle.component';
import { PagePlaceholderComponent } from 'src/app/shared/page-placeholder.component';
import { FooterComponent } from 'src/app/shared/footer.component';
import { LatestComponent } from './latest.component';
import { RankingComponent } from './ranking.component';
import { ComparisonComponent } from './comparison.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    HomePageRoutingModule,
    SparkleComponent,
    FooterComponent,
    PagePlaceholderComponent,
    LatestComponent,
    RankingComponent,
    ComparisonComponent,
  ],
  declarations: [HomePage],
})
export class HomePageModule {}

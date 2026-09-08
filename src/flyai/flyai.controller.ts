import { Body, Controller, Headers, HttpException, HttpStatus, Post, UnauthorizedException } from '@nestjs/common'
import { FlyaiSearchService } from './flyai-search.service'

@Controller('api/search')
export class FlyaiController {
  constructor(private readonly flyaiSearch: FlyaiSearchService) {}

  /** 机票搜索 */
  @Post('flights')
  async flights(@Body() body: any, @Headers('x-outu-token') token?: string) {
    this.checkConfigured()
    this.checkToken(token)
    try {
      const data = await this.flyaiSearch.searchFlights({
        origin: body.origin,
        destination: body.destination,
        depDate: body.dep_date,
        backDate: body.back_date,
        sortType: body.sort_type,
        maxPrice: body.max_price,
        limit: 20
      })
      return { data, error: null }
    } catch (e: any) {
      return this.err(e)
    }
  }

  /** 酒店搜索 */
  @Post('hotels')
  async hotels(@Body() body: any, @Headers('x-outu-token') token?: string) {
    this.checkConfigured()
    this.checkToken(token)
    try {
      const data = await this.flyaiSearch.searchHotels({
        destName: body.dest_name,
        checkInDate: body.check_in_date,
        checkOutDate: body.check_out_date,
        poiName: body.poi_name,
        hotelStars: body.hotel_stars,
        sort: body.sort,
        maxPrice: body.max_price,
        limit: 20
      })
      return { data, error: null }
    } catch (e: any) {
      return this.err(e)
    }
  }

  /** POI / 景点搜索 */
  @Post('poi')
  async poi(@Body() body: any, @Headers('x-outu-token') token?: string) {
    this.checkConfigured()
    this.checkToken(token)
    try {
      const data = await this.flyaiSearch.searchPois({
        cityName: body.city_name,
        keyword: body.keyword,
        category: body.category,
        poiLevel: body.poi_level,
        limit: 20
      })
      return { data, error: null }
    } catch (e: any) {
      return this.err(e)
    }
  }

  /** 关键词全域搜索 */
  @Post('keyword')
  async keyword(@Body() body: any, @Headers('x-outu-token') token?: string) {
    this.checkConfigured()
    this.checkToken(token)
    try {
      const data = await this.flyaiSearch.keywordSearch({ query: body.query, limit: 20 })
      return { data, error: null }
    } catch (e: any) {
      return this.err(e)
    }
  }

  private checkConfigured() {
    if (!this.flyaiSearch.isConfigured) {
      throw new HttpException(
        { data: null, error: 'FLY_API_KEY 未配置' },
        HttpStatus.SERVICE_UNAVAILABLE
      )
    }
  }

  private checkToken(token?: string) {
    const expected = process.env.API_TOKEN
    if (expected && token !== expected) {
      throw new UnauthorizedException({ data: null, error: '接口鉴权失败' })
    }
  }

  private err(e: any) {
    return { data: null, error: String(e?.message || e) }
  }
}
